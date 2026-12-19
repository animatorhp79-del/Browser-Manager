import type { NativeWindow } from '@shared/process-scan'
import type { Profile } from '@shared/types'
import * as profilesRepo from '../db/repos/profiles.repo'
import * as log from '../utils/log'
import { getForwarder, stopForwarder } from './proxy-forwarder'
import { isPidAlive } from '../utils/process'
import {
  normalizePathKey,
  resumeScanning,
  scanBrowserProcesses,
  stopCurrentScan,
  type ScannedBrowserProcess
} from './process-scanner'
import * as registry from './runtime-registry'

// Theo dõi trạng thái chạy bằng polling process hệ thống (S15, SPEC 6.5).
// Registry là nguồn sự thật trong bộ nhớ; monitor đối chiếu registry với
// process thật mỗi 3s (giãn 10s khi không profile nào chạy + cửa sổ không
// focus — REVIEW E3) để nhận diện profile mồ côi sau khi app khởi động lại
// và phát hiện browser đã đóng dù child exit bị bỏ sót.

const POLL_MS = 3000
const POLL_IDLE_MS = 10000
/** Chưa chắc chắn (quét hỏng, danh sách cũ…) thì cần từng này lượt liên tiếp mới detach. */
const MISS_LIMIT = 2

interface MonitorOptions {
  isWindowFocused: () => boolean
  /** Chỉ ở dev mới log thời gian mỗi lượt quét. */
  dev: boolean
}

let options: MonitorOptions | null = null
let timer: ReturnType<typeof setTimeout> | null = null
let running = false
let scanning: Promise<ScannedBrowserProcess[] | null> | null = null
let queuedScan: Promise<ScannedBrowserProcess[] | null> | null = null
let initialScan: Promise<unknown> | null = null
const missCounts = new Map<string, number>()
let scanFailing = false
let closedNotifier: ((profileId: string) => void) | null = null
let proxyLostNotifier: ((profileId: string) => void) | null = null
/**
 * Profile đang chạy nhưng mất forwarder proxy xác thực (mồ côi sau khi app
 * khởi động lại — REVIEW C6). Giữ ở main để profiles:statuses trả kèm:
 * lượt quét đầu chạy trước khi renderer kịp subscribe event.
 */
const proxyLostIds = new Set<string>()

// Thống kê hiệu năng quét để ghi PROGRESS.md (ms trung bình + CPU ước tính).
let scanCount = 0
let scanTotalMs = 0

/** Profile gốc (S21): nhận cửa sổ đang mở của profile gốc sau mỗi lượt quét thành công. */
let nativeWindowsListener: ((windows: NativeWindow[]) => void) | null = null

export function setNativeWindowsListener(fn: (windows: NativeWindow[]) => void): void {
  nativeWindowsListener = fn
}

export function setClosedNotifier(fn: (profileId: string) => void): void {
  closedNotifier = fn
}

export function setProxyLostNotifier(fn: (profileId: string) => void): void {
  proxyLostNotifier = fn
}

export function isProxyLost(profileId: string): boolean {
  return proxyLostIds.has(profileId)
}

/** Launcher mở lại qua forwarder mới → hết mất proxy. */
export function clearProxyLost(profileId: string): void {
  proxyLostIds.delete(profileId)
}

// Detach ở bất kỳ đường nào (monitor, closeProfile) đều phát profile:closed
// ngoài status-changed mà registry đã phát qua onRuntimeChanged.
// Profile tắt → đóng forwarder của nó (S16), hết trạng thái mất proxy.
registry.onRuntimeChanged((change) => {
  missCounts.delete(change.profileId)
  if (!change.running) {
    proxyLostIds.delete(change.profileId)
    void stopForwarder(change.profileId)
    closedNotifier?.(change.profileId)
  }
})

// Child của launcher exit: KHÔNG detach ngay (browser có thể đã chuyển giao
// cho instance khác) — quét ngay để xác nhận, quét tiếp 1 lượt sau 800ms để
// đủ 2 lượt không thấy mới detach, vẫn trong mục tiêu dot xám < 5s.
registry.onChildExit(() => {
  void scanNow().then(() => {
    if (!running) return
    setTimeout(() => {
      if (running) void scanNow()
    }, 800)
  })
})

/**
 * Đối chiếu registry với kết quả quét. found = null: lượt quét hỏng → chỉ dựa vào PID còn sống
 * hay không, để profile đã tắt không kẹt "đang mở" khi PowerShell không dùng được.
 */
function reconcile(found: ScannedBrowserProcess[] | null): void {
  const foundProfileIds = new Set<string>()
  // Profile có process trong danh sách nhưng đã tắt: danh sách cũ, chờ lượt sau mới kết luận.
  const staleProfileIds = new Set<string>()
  if (found) {
    // Map userDataDir → profileId từ DB (làm mới mỗi lượt: profile tạo/xoá
    // được nhận ngay, chi phí không đáng kể với số profile nhỏ).
    const byDir = new Map<string, Profile>()
    for (const profile of profilesRepo.list()) {
      byDir.set(normalizePathKey(profile.userDataDir), profile)
    }
    for (const proc of found) {
      const profile = byDir.get(normalizePathKey(proc.userDataDir))
      if (!profile || foundProfileIds.has(profile.id)) continue
      const profileId = profile.id
      // Danh sách chụp trước khi browser tắt: attach lại sẽ làm profile vừa đóng nháy "đang mở".
      if (!isPidAlive(proc.pid)) {
        staleProfileIds.add(profileId)
        continue
      }
      foundProfileIds.add(profileId)
      missCounts.delete(profileId)
      // Profile mồ côi (chưa có trong registry, app vừa restart) được mở qua forwarder:
      // forwarder đã mất theo app cũ → báo mất proxy (REVIEW C6). Xét theo dòng lệnh của
      // browser, không theo proxy trong DB: người dùng có thể đã đổi proxy sau khi mở.
      if (
        proc.viaForwarder &&
        !registry.get(profileId) &&
        !getForwarder(profileId) &&
        !proxyLostIds.has(profileId)
      ) {
        proxyLostIds.add(profileId)
        log.warn(
          `[monitor] Profile ${profileId} đang chạy mồ côi với proxy xác thực — forwarder đã mất, cần đóng và mở lại`
        )
        proxyLostNotifier?.(profileId)
      }
      if (getForwarder(profileId)) proxyLostIds.delete(profileId)
      // Chưa có trong registry → profile mồ côi (app vừa restart) attach;
      // đã có nhưng pid khác → cập nhật pid.
      registry.attachOrUpdate(profileId, proc.pid)
    }
  }

  for (const entry of registry.all()) {
    if (foundProfileIds.has(entry.profileId)) continue
    // Process do chính app spawn còn sống thì chắc chắn đang chạy, scan chưa thấy chỉ là chậm.
    // Hỏi thẳng Windows chứ không chỉ chờ sự kiện 'exit' của child (S14 từng nghi bị sót).
    const pidAlive = isPidAlive(entry.pid)
    if ((found === null || entry.child?.pid === entry.pid) && pidAlive) {
      missCounts.delete(entry.profileId)
      continue
    }
    const misses = (missCounts.get(entry.profileId) ?? 0) + 1
    // Quét thành công không thấy + PID đã chết = chắc chắn đã đóng, không cần chờ lượt 2
    // (profile mồ côi không có sự kiện exit, chờ 2 lượt mất tới ~7 giây).
    const certain = found !== null && !pidAlive && !staleProfileIds.has(entry.profileId)
    if (certain || misses >= MISS_LIMIT) {
      log.info(
        `[monitor] Profile ${entry.profileId} (PID ${entry.pid}) không còn process sau ${misses} lượt quét — đánh dấu đã đóng`
      )
      registry.detach(entry.profileId)
    } else {
      missCounts.set(entry.profileId, misses)
    }
  }
}

/** Trả danh sách process thấy được; null = lượt quét hỏng (không có nghĩa là không có process). */
async function runScan(): Promise<ScannedBrowserProcess[] | null> {
  const startedAt = Date.now()
  let found: ScannedBrowserProcess[] | null = null
  let nativeWindows: NativeWindow[] | null = null
  try {
    const result = await scanBrowserProcesses()
    found = result.profiles
    nativeWindows = result.nativeWindows
    const elapsed = Date.now() - startedAt
    scanCount++
    scanTotalMs += elapsed
    if (scanFailing) log.info('[monitor] Quét process hoạt động lại')
    scanFailing = false
    if (options?.dev) {
      log.info(
        `[monitor] Quét process ${elapsed}ms (trung bình ${Math.round(scanTotalMs / scanCount)}ms/${scanCount} lượt, thấy ${found.length} process profile)`
      )
    }
  } catch (err) {
    if (!running) return null
    // Chỉ log lần hỏng đầu, không ghi lặp mỗi 3 giây.
    if (!scanFailing) log.warn('[monitor] Quét process lỗi, tạm theo dõi bằng PID:', err)
    scanFailing = true
  }
  if (!running) return null
  try {
    reconcile(found)
  } catch (err) {
    log.warn('[monitor] Không đối chiếu được trạng thái:', err)
  }
  if (nativeWindows !== null) {
    try {
      nativeWindowsListener?.(nativeWindows)
    } catch (err) {
      log.warn('[monitor] Không cập nhật được trạng thái profile gốc:', err)
    }
  }
  return found
}

/** Quét ngay 1 lượt; đang quét dở thì xếp hàng quét lại ngay sau khi xong. null = quét hỏng. */
export function scanNow(): Promise<ScannedBrowserProcess[] | null> {
  if (!running) return Promise.resolve(null)
  if (scanning) {
    // Gộp mọi lượt gọi trong lúc đang quét thành đúng 1 lượt quét tiếp theo.
    queuedScan ??= scanning.then(() => {
      queuedScan = null
      return scanNow()
    })
    return queuedScan
  }
  scanning = runScan().finally(() => {
    scanning = null
  })
  return scanning
}

/** Chờ lượt quét đầu tiên lúc khởi động xong (renderer hỏi statuses sau đó mới đúng profile mồ côi). */
export async function whenInitialScanDone(): Promise<void> {
  await initialScan
}

function scheduleNext(): void {
  if (!running || !options) return
  const idle = registry.all().length === 0 && !options.isWindowFocused()
  timer = setTimeout(
    () => {
      void scanNow().then(scheduleNext)
    },
    idle ? POLL_IDLE_MS : POLL_MS
  )
}

export function startProcessMonitor(opts: MonitorOptions): void {
  if (running) return
  options = opts
  running = true
  resumeScanning()
  // Quét ngay khi khởi động để profile mồ côi hiện đúng trạng thái.
  initialScan = scanNow()
  void initialScan.then(scheduleNext)
  log.info('[monitor] Đã bật theo dõi process (poll 3s, giãn 10s khi rảnh + không focus)')
}

/** Dừng hẳn khi app quit: clearTimeout + kill PowerShell đang chạy, không giữ app sống. */
export function stopProcessMonitor(): void {
  running = false
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  stopCurrentScan()
  if (scanCount > 0) {
    const avg = Math.round(scanTotalMs / scanCount)
    log.info(
      `[monitor] Đã dừng. Quét ${scanCount} lượt, trung bình ${avg}ms/lượt ` +
        `(CPU ước tính ~${((avg / POLL_MS) * 100).toFixed(1)}% của 1 nhân khi poll 3s)`
    )
  }
}
