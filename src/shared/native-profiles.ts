// Đọc danh sách profile gốc từ nội dung file Local State của trình duyệt
// (S21, REVIEW D16). Hàm thuần để script kiểm tra gọi với dữ liệu giả.
//
// AN TOÀN DỮ LIỆU: chỉ lấy tên thư mục + name. Local State còn chứa
// user_name/gaia_name/gaia_id (email, tên tài khoản) — tuyệt đối không
// đọc ra, không trả về, không log các trường đó.

import type { BrowserId } from './types'

/** Khoá duy nhất của profile gốc, dùng chung main ↔ renderer. */
export function nativeProfileKey(browserId: BrowserId, dirName: string): string {
  return `${browserId}:${dirName}`
}

export interface NativeProfileEntry {
  dirName: string
  name: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Key trong info_cache phải là tên thư mục đơn: khác basename của chính nó,
 * '.', '..', hay chứa / \ : đều bị bỏ (key lạ không bao giờ được ghép
 * thành đường dẫn).
 */
function isPlainDirName(key: string): boolean {
  return (
    key.length > 0 &&
    key !== '.' &&
    key !== '..' &&
    !key.includes('/') &&
    !key.includes('\\') &&
    !key.includes(':')
  )
}

/** Default trước, rồi Profile N theo SỐ (Profile 2 trước Profile 10), còn lại theo tên. */
function compareDirNames(a: string, b: string): number {
  const rank = (dirName: string): [number, number, string] => {
    if (dirName === 'Default') return [0, 0, '']
    const match = /^Profile (\d+)$/.exec(dirName)
    if (match) return [1, Number(match[1]), '']
    return [2, 0, dirName]
  }
  const [rankA, numA, textA] = rank(a)
  const [rankB, numB, textB] = rank(b)
  if (rankA !== rankB) return rankA - rankB
  if (numA !== numB) return numA - numB
  return textA.localeCompare(textB)
}

/**
 * Parse Local State → danh sách {dirName, name} đã sắp xếp.
 * - JSON hỏng / gốc không phải object / info_cache không phải object → ném lỗi
 *   (service coi là unreadable và thử lại).
 * - Thiếu profile.info_cache → danh sách rỗng, không phải lỗi.
 * - Bỏ "System Profile", "Guest Profile", is_ephemeral = true, key không
 *   phải tên thư mục đơn. name thiếu/rỗng/không phải chữ → dùng tên thư mục.
 * Việc thư mục có tồn tại thật không là của service (hàm này không đụng đĩa).
 */
export function parseLocalState(text: string): NativeProfileEntry[] {
  const root: unknown = JSON.parse(text)
  if (!isRecord(root)) throw new Error('Local State: gốc không phải object')
  const profile = root.profile
  if (profile === undefined) return []
  if (!isRecord(profile)) throw new Error('Local State: profile không phải object')
  const infoCache = profile.info_cache
  if (infoCache === undefined) return []
  if (!isRecord(infoCache)) throw new Error('Local State: info_cache không phải object')

  const entries: NativeProfileEntry[] = []
  for (const [dirName, value] of Object.entries(infoCache)) {
    if (dirName === 'System Profile' || dirName === 'Guest Profile') continue
    if (!isPlainDirName(dirName)) continue
    if (!isRecord(value)) continue
    if (value.is_ephemeral === true) continue
    const rawName = value.name
    const name = typeof rawName === 'string' && rawName.trim() !== '' ? rawName : dirName
    entries.push({ dirName, name })
  }
  entries.sort((a, b) => compareDirNames(a.dirName, b.dirName))
  return entries
}

/**
 * Các profile đang có cửa sổ thường, trình duyệt tự ghi ở profile.last_active_profiles (đo trên cả
 * 3 trình duyệt: ghi trễ tối đa ~10 giây, không tính cửa sổ ẩn danh). Danh sách CÒN NGUYÊN sau khi
 * trình duyệt tắt → chỉ có nghĩa khi tiến trình gốc đang có cửa sổ.
 */
export function parseActiveProfiles(text: string): string[] {
  const root: unknown = JSON.parse(text)
  if (!isRecord(root)) throw new Error('Local State: gốc không phải object')
  const active = isRecord(root.profile) ? root.profile.last_active_profiles : undefined
  return Array.isArray(active) ? active.filter((item) => typeof item === 'string') : []
}
