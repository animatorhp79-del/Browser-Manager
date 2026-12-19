import * as profilesRepo from '../db/repos/profiles.repo'
import * as log from '../utils/log'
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
/** Số lượt quét liên tiếp không thấy process mới detach (tránh nháy do PowerShell chậm). */
const MISS_LIMIT = 2

interface MonitorOptions {
  isWindowFocused: () => boolean
  /** Chỉ ở dev mới log thời gian mỗi lượt quét. */
  dev: boolean
}

let options: MonitorOptions | null = null
let timer: ReturnType<typeof setTimeout> | null = null
let running = false
let scanning: Promise<void> | null = null
let queuedScan: Promise<void> | null = null
let initialScan: Promise<void> | null = null
const missCounts = new Map<string, number>()
let lastScan: ScannedBrowserProcess[] = []
let closedNotifier: ((profileId: string) => void) | null = null

// Thống kê hiệu năng quét để ghi PROGRESS.md (ms trung bình + CPU ước tính).
let scanCount = 0
let scanTotalMs = 0

export function setClosedNotifier(fn: (profileId: string) => void): void {
  closedNotifier = fn
}

// Detach ở bất kỳ đường nào (monitor, closeProfile) đều phát profile:closed
// ngoài status-changed mà registry đã phát qua onRuntimeChanged.
registry.onRuntimeChanged((change) => {
  if (!change.running) {
    missCounts.delete(change.profileId)
    closedNotifier?.(change.profileId)
  } else {
    missCounts.delete(change.profileId)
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

function reconcile(found: ScannedBrowserProcess[]): void {
  lastScan = found
  // Map userDataDir → profileId từ DB (làm mới mỗi lượt: profile tạo/xoá
  // được nhận ngay, chi phí không đáng kể với số profile nhỏ).
  const byDir = new Map<string, string>()
  for (const profile of profilesRepo.list()) {
    byDir.set(normalizePathKey(profile.userDataDir), profile.id)
  }

  const foundProfileIds = new Set<string>()
  for (const proc of found) {
    const profileId = byDir.get(normalizePathKey(proc.userDataDir))
    if (!profileId || foundProfileIds.has(profileId)) continue
    foundProfileIds.add(profileId)
    missCounts.delete(profileId)
    // Chưa có trong registry → profile mồ côi (app vừa restart) attach;
    // đã có nhưng pid khác → cập nhật pid.
    registry.attachOrUpdate(profileId, proc.pid)
  }

  for (const entry of registry.all()) {
    if (foundProfileIds.has(entry.profileId)) continue
    // Child do chính app spawn còn sống (chưa exit) thì chắc chắn đang chạy,
    // scan chưa thấy chỉ là chậm — không tính lượt hụt.
    if (entry.child && entry.child.exitCode === null && !entry.child.killed) {
      missCounts.delete(entry.profileId)
      continue
    }
    const misses = (missCounts.get(entry.profileId) ?? 0) + 1
    if (misses >= MISS_LIMIT) {
      log.info(
        `[monitor] Profile ${entry.profileId} (PID ${entry.pid}) không còn process sau ${misses} lượt quét — đánh dấu đã đóng`
      )
      registry.detach(entry.profileId)
    } else {
      missCounts.set(entry.profileId, misses)
    }
  }
}

async function runScan(): Promise<void> {
  const startedAt = Date.now()
  try {
    const found = await scanBrowserProcesses()
    const elapsed = Date.now() - startedAt
    scanCount++
    scanTotalMs += elapsed
    if (options?.dev) {
      log.info(
        `[monitor] Quét process ${elapsed}ms (trung bình ${Math.round(scanTotalMs / scanCount)}ms/${scanCount} lượt, thấy ${found.length} process profile)`
      )
    }
    reconcile(found)
  } catch (err) {
    // Quét lỗi/timeout: giữ nguyên trạng thái, không tính lượt hụt.
    if (running) log.warn('[monitor] Quét process lỗi, giữ nguyên trạng thái:', err)
  }
}

/** Quét ngay 1 lượt; đang quét dở thì xếp hàng quét lại ngay sau khi xong. */
export function scanNow(): Promise<void> {
  if (!running) return Promise.resolve()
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

/** Kết quả quét mới nhất (closeProfile xác nhận PID trước khi taskkill, chống PID tái sử dụng). */
export function getLastScan(): ScannedBrowserProcess[] {
  return lastScan
}

/** Chờ lượt quét đầu tiên lúc khởi động xong (renderer hỏi statuses sau đó mới đúng profile mồ côi). */
export function whenInitialScanDone(): Promise<void> {
  return initialScan ?? Promise.resolve()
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
