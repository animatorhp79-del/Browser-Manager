import { existsSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AppError } from '@shared/errors'
import { parseLocalState, type NativeProfileEntry } from '@shared/native-profiles'
import { privateSwitch } from '@shared/private-switch'
import {
  BROWSER_IDS,
  type BrowserId,
  type NativeProfile,
  type NativeProfileList
} from '@shared/types'
import { validateNativeLaunchOptions, validateNativeNotesInput } from '@shared/validation'
import * as browsersRepo from '../db/repos/browsers.repo'
import * as nativeProfilesRepo from '../db/repos/native-profiles.repo'
import { errorCode } from '../utils/fs'
import * as log from '../utils/log'
import { spawnBrowser } from './browser-launcher'

// Profile gốc của trình duyệt (S21, REVIEW D16).
//
// ⚠ AN TOÀN DỮ LIỆU: thư mục gốc là dữ liệu thật của người dùng. Service này
// CHỈ ĐỌC đúng 1 file ở đó: Local State. Không ghi/xoá/đổi tên/sao chép bất
// cứ gì (kể cả lockfile, Preferences). Profile gốc không nằm trong bảng
// profiles và không đi qua launchProfile/closeProfile/deleteProfile/
// updateProfile/runtime-registry/process-monitor.
// Từ Local State chỉ lấy tên thư mục + name (parseLocalState); không đọc ra,
// gửi sang renderer hay ghi log email/tên tài khoản. Log chỉ ghi số lượng.

/** Thư mục User Data mặc định của từng trình duyệt, tính từ LOCALAPPDATA. */
const NATIVE_ROOT_PARTS: Record<BrowserId, string[]> = {
  chrome: ['Google', 'Chrome', 'User Data'],
  edge: ['Microsoft', 'Edge', 'User Data'],
  coccoc: ['CocCoc', 'Browser', 'User Data']
}

function nativeRootDir(browserId: BrowserId): string | null {
  const localAppData = process.env.LOCALAPPDATA
  if (!localAppData) return null
  return join(localAppData, ...NATIVE_ROOT_PARTS[browserId])
}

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
async function readBrowserNative(browserId: BrowserId): Promise<BrowserNativeRead> {
  const root = nativeRootDir(browserId)
  if (root === null) return { entries: [], unreadable: false }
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
async function assertNativeExists(browserId: BrowserId, dirName: string): Promise<void> {
  const read = await readBrowserNative(browserId)
  if (read.unreadable) throw new AppError('NATIVE_LIST_UNREADABLE')
  if (!read.entries.some((entry) => entry.dirName === dirName)) {
    throw new AppError('NATIVE_PROFILE_NOT_FOUND')
  }
}

// Renderer nạp lại mỗi lần focus: chỉ ghi log khi kết quả đổi, không thì app.log đầy dòng trùng.
let lastListLog = ''

/** Danh sách profile gốc cả 3 trình duyệt, kèm ghi chú/lần mở cuối từ DB app. */
export async function listNativeProfiles(): Promise<NativeProfileList> {
  const profiles: NativeProfile[] = []
  const unreadable: BrowserId[] = []
  const counts: string[] = []
  const reads = await Promise.all(BROWSER_IDS.map(readBrowserNative))
  // Đọc DB SAU khi đọc xong file: ghi chú vừa lưu trong lúc chờ không bị danh sách cũ đè lên.
  const metaByKey = new Map(
    nativeProfilesRepo.list().map((meta) => [`${meta.browserId}:${meta.dirName}`, meta])
  )
  // Thứ tự cố định Chrome → Edge → Cốc Cốc; trong mỗi loại parseLocalState đã sắp.
  for (const [index, browserId] of BROWSER_IDS.entries()) {
    const read = reads[index]
    if (read.unreadable) unreadable.push(browserId)
    counts.push(`${browserId}=${read.entries.length}`)
    for (const entry of read.entries) {
      const meta = metaByKey.get(`${browserId}:${entry.dirName}`)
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
  return { profiles, unreadable }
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
  const key = `${opts.browserId}:${opts.dirName}`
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
    // attach registry, không theo dõi trạng thái profile gốc.
    child.unref()
    nativeProfilesRepo.upsertLastLaunched(opts.browserId, opts.dirName)
    log.info(`[native] Đã mở profile gốc ${opts.browserId} pid=${child.pid ?? '?'}`)
    return { pid: child.pid ?? 0 }
  } finally {
    launchingNative.delete(key)
  }
}
