import { existsSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AppError } from '@shared/errors'
import {
  nativeProfileKey,
  nativeStatusKey,
  windowStatusKey,
  parseLocalState,
  type NativeProfileEntry
} from '@shared/native-profiles'
import { privateSwitch } from '@shared/private-switch'
import {
  BROWSER_IDS,
  type BrowserId,
  type NativeProfile,
  type NativeProfileList
} from '@shared/types'
import type { NativeWindow } from '@shared/process-scan'
import {
  validateNativeLaunchOptions,
  validateNativeNotesInput,
  validateNativeProfileRef
} from '@shared/validation'
import * as browsersRepo from '../db/repos/browsers.repo'
import * as nativeProfilesRepo from '../db/repos/native-profiles.repo'
import { errorCode } from '../utils/fs'
import * as log from '../utils/log'
import { getNativeRootDirs } from '../utils/paths'
import { spawnBrowser } from './browser-launcher'
import { closeWindows } from './native-windows'
import { scanNow, setNativeWindowsListener } from './process-monitor'
import { scanBrowserProcesses } from './process-scanner'

// Profile gốc của trình duyệt (S21, REVIEW D16).
//
// ⚠ AN TOÀN DỮ LIỆU: thư mục gốc là dữ liệu thật của người dùng. Service này
// CHỈ ĐỌC đúng 1 file ở đó: Local State. Không ghi/xoá/đổi tên/sao chép bất
// cứ gì (kể cả lockfile, Preferences). Profile gốc không nằm trong bảng
// profiles và không đi qua launchProfile/closeProfile/deleteProfile/
// updateProfile/runtime-registry/process-monitor.
// Từ Local State chỉ lấy tên thư mục + name. Email Google do google-account-service đọc
// riêng (REVIEW D21). Không ghi log email/tên tài khoản, log chỉ ghi số lượng.

/** Lỗi đọc lần trước theo trình duyệt: chỉ ghi log khi lỗi mới hoặc đổi mã. */
const lastReadError = new Map<BrowserId, string>()

interface BrowserNativeRead {
  entries: NativeProfileEntry[]
  unreadable: boolean
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Đọc Local State của một trình duyệt.
 * - Không có thư mục gốc / không có Local State → rỗng, không phải lỗi.
 * - Đọc/parse lỗi → thử lại 2 lần cách 200ms (trình duyệt có thể đang ghi),
 *   vẫn lỗi → unreadable (2 trình duyệt kia vẫn hiện).
 * - Bỏ mục mà thư mục profile không tồn tại (chỉ kiểm tra tồn tại, không đọc).
 */
export async function readBrowserNative(browserId: BrowserId): Promise<BrowserNativeRead> {
  const root = getNativeRootDirs()[browserId]
  if (root === undefined) return { entries: [], unreadable: false }
  const localStatePath = join(root, 'Local State')
  if (!existsSync(localStatePath)) return { entries: [], unreadable: false }

  let lastError: unknown = null
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const text = await readFile(localStatePath, 'utf8')
      const entries = parseLocalState(text).filter((entry) => {
        try {
          return statSync(join(root, entry.dirName)).isDirectory()
        } catch {
          return false
        }
      })
      lastReadError.delete(browserId)
      return { entries, unreadable: false }
    } catch (err) {
      lastError = err
      if (attempt < 2) await sleep(200)
    }
  }
  // Chỉ ghi mã lỗi, không ghi nội dung file (có thể chứa email tài khoản).
  const code = errorCode(lastError) ?? 'parse'
  if (lastReadError.get(browserId) !== code) {
    lastReadError.set(browserId, code)
    log.warn(`[native] Không đọc được Local State của ${browserId} (lỗi: ${code})`)
  }
  return { entries: [], unreadable: true }
}

/**
 * Profile phải còn trong Local State vừa đọc. Không đọc được file thì KHÔNG kết luận
 * "đã bị xoá": báo mã riêng để người dùng biết thử lại.
 */
async function assertNativeExists(
  browserId: BrowserId,
  dirName: string
): Promise<NativeProfileEntry[]> {
  const read = await readBrowserNative(browserId)
  if (read.unreadable) throw new AppError('NATIVE_LIST_UNREADABLE')
  if (!read.entries.some((entry) => entry.dirName === dirName)) {
    throw new AppError('NATIVE_PROFILE_NOT_FOUND')
  }
  return read.entries
}

// Renderer nạp lại mỗi lần focus: chỉ ghi log khi kết quả đổi, không thì app.log đầy dòng trùng.
let lastListLog = ''

/** Danh sách profile gốc cả 3 trình duyệt, kèm ghi chú/lần mở cuối từ DB app. */
export async function listNativeProfiles(): Promise<NativeProfileList> {
  // Renderer gọi mỗi khi cửa sổ app được focus: quét ngay, lúc ở nền monitor giãn tới 10 giây.
  void scanNow()
  const profiles: NativeProfile[] = []
  const unreadable: BrowserId[] = []
  const counts: string[] = []
  const reads = await Promise.all(BROWSER_IDS.map(readBrowserNative))
  // Đọc DB SAU khi đọc xong file: ghi chú vừa lưu trong lúc chờ không bị danh sách cũ đè lên.
  const metaByKey = new Map(
    nativeProfilesRepo.list().map((meta) => [nativeProfileKey(meta.browserId, meta.dirName), meta])
  )
  // Thứ tự cố định Chrome → Edge → Cốc Cốc; trong mỗi loại parseLocalState đã sắp.
  for (const [index, browserId] of BROWSER_IDS.entries()) {
    const read = reads[index]
    if (read.unreadable) unreadable.push(browserId)
    counts.push(`${browserId}=${read.entries.length}`)
    for (const entry of read.entries) {
      const meta = metaByKey.get(nativeProfileKey(browserId, entry.dirName))
      profiles.push({
        browserId,
        dirName: entry.dirName,
        name: entry.name,
        notes: meta?.notes ?? '',
        lastLaunchedAt: meta?.lastLaunchedAt ?? null
      })
    }
  }
  const summary = `${counts.join(' ')} không đọc được=${unreadable.join(',') || 'không'}`
  if (summary !== lastListLog) {
    lastListLog = summary
    log.info(`[native] Profile gốc: ${summary}`)
  }
  return { profiles, unreadable, running: [...runningNative] }
}

// ---------- Trạng thái đang mở ----------
// Đang mở = có ít nhất 1 cửa sổ mang mã của profile (native-windows.ts), kể cả cửa sổ ẩn danh.
// Không đi qua runtime-registry: registry dùng để đóng cả process.

let runningNative = new Set<string>()
let nativeStatusNotifier: ((running: string[]) => void) | null = null

export function setNativeStatusNotifier(fn: (running: string[]) => void): void {
  nativeStatusNotifier = fn
}

function refreshNativeRunning(windows: NativeWindow[]): void {
  const next = new Set(windows.map((item) => windowStatusKey(item.browserId, item.appId)))
  const same = next.size === runningNative.size && [...next].every((key) => runningNative.has(key))
  if (same) return
  runningNative = next
  nativeStatusNotifier?.([...next])
}

setNativeWindowsListener(refreshNativeRunning)

/**
 * Đóng mọi cửa sổ của đúng 1 profile gốc (người dùng yêu cầu, REVIEW D20). Không bao giờ kill:
 * trình duyệt tự lưu phiên, tự hỏi khi đang tải file; profile gốc khác không bị ảnh hưởng.
 * Không còn cửa sổ nào → im lặng thành công như profile App.
 */
export async function closeNativeProfile(input: unknown): Promise<void> {
  const { browserId, dirName } = validateNativeProfileRef(input)
  const entries = await assertNativeExists(browserId, dirName)
  const key = nativeStatusKey(browserId, dirName)
  // "Profile 1" và "Profile1" cho cùng mã cửa sổ: thà không đóng còn hơn đóng nhầm.
  if (entries.filter((entry) => nativeStatusKey(browserId, entry.dirName) === key).length !== 1) {
    throw new AppError('PROFILE_CLOSE_FAILED')
  }
  let left = 0
  try {
    const { nativeWindows } = await scanBrowserProcesses()
    const handlesByPid = new Map<number, number[]>()
    for (const item of nativeWindows) {
      if (windowStatusKey(item.browserId, item.appId) !== key) continue
      handlesByPid.set(item.pid, [...(handlesByPid.get(item.pid) ?? []), item.handle])
    }
    for (const [pid, handles] of handlesByPid) left += await closeWindows(pid, handles)
  } catch (err) {
    log.warn(`[native] Không đóng được profile gốc ${browserId}:`, err)
    throw new AppError('PROFILE_CLOSE_FAILED')
  }
  await scanNow()
  if (left > 0) throw new AppError('NATIVE_CLOSE_PENDING')
  log.info(`[native] Đã đóng profile gốc ${browserId}`)
}

/** Sửa ghi chú profile gốc; profile phải còn tồn tại trong Local State. */
export async function updateNativeNotes(input: unknown): Promise<void> {
  const { browserId, dirName, notes } = validateNativeNotesInput(input)
  await assertNativeExists(browserId, dirName)
  nativeProfilesRepo.upsertNotes(browserId, dirName, notes)
}

/** Profile gốc đang được mở (chặn gọi lần 2 trong lúc lần 1 chưa xong). */
const launchingNative = new Set<string>()

/**
 * Mở profile gốc: đọc lại Local State ngay lúc mở, dirName phải trùng khớp
 * chính xác 1 mục trong danh sách vừa đọc → không thì NATIVE_PROFILE_NOT_FOUND
 * và KHÔNG spawn (tên lạ sẽ làm trình duyệt tự tạo profile mới trong dữ
 * liệu thật — đã đo, REVIEW D16).
 * Args đúng bằng --profile-directory=<dir> (+ cờ riêng tư nếu ẩn danh):
 * không --user-data-dir, không proxy, không cờ nào khác.
 */
export async function launchNativeProfile(input: unknown): Promise<{ pid: number }> {
  const opts = validateNativeLaunchOptions(input)
  const key = nativeProfileKey(opts.browserId, opts.dirName)
  if (launchingNative.has(key)) {
    throw new AppError('PROFILE_ALREADY_RUNNING')
  }
  launchingNative.add(key)
  try {
    await assertNativeExists(opts.browserId, opts.dirName)
    const browser = browsersRepo.get(opts.browserId)
    if (!browser || !browser.installed || !browser.exePath || !existsSync(browser.exePath)) {
      throw new AppError('BROWSER_NOT_INSTALLED', {
        name: browser?.displayName ?? opts.browserId
      })
    }
    const args = [`--profile-directory=${opts.dirName}`]
    if (opts.incognito) args.push(privateSwitch(opts.browserId))
    const child = await spawnBrowser(browser.exePath, args)
    // Process con thoát mã 0 sau ~0,1s là BÌNH THƯỜNG khi trình duyệt đang
    // mở sẵn (chuyển yêu cầu cho tiến trình chính): không báo lỗi, không
    // attach registry.
    child.unref()
    // Cửa sổ trình duyệt vừa lấy focus nên monitor giãn còn 10 giây: tự quét vài lượt để thẻ đổi ngay.
    for (const delay of [1000, 2500, 5000]) setTimeout(() => void scanNow(), delay)
    nativeProfilesRepo.upsertLastLaunched(opts.browserId, opts.dirName)
    log.info(`[native] Đã mở profile gốc ${opts.browserId} pid=${child.pid ?? '?'}`)
    return { pid: child.pid ?? 0 }
  } finally {
    launchingNative.delete(key)
  }
}
