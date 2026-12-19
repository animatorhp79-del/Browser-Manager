import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { errorCode, retryOnLocked } from '../utils/fs'
import * as log from '../utils/log'

// Đọc/ghi file Default/Preferences của profile (S09, REVIEW D5).
//
// ⚠ CHỈ được ghi Preferences khi profile KHÔNG chạy: Chrome giữ file trong bộ
// nhớ và ghi đè khi thoát, ghi lúc đang chạy sẽ bị mất (hoặc hỏng file).
// Launcher ở S14 đảm bảo điều này (ghi trước khi spawn, profile đang chạy thì
// không ghi). Hàm ở đây không tự kiểm tra trạng thái chạy.

export type PreferencesObject = Record<string, unknown>

function isPlainObject(value: unknown): value is PreferencesObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function getPreferencesPath(userDataDir: string): string {
  return join(userDataDir, 'Default', 'Preferences')
}

/**
 * Đọc Preferences → object. Chưa có file → {}.
 * JSON hỏng (hoặc không phải object) → backup thành Preferences.bak rồi trả {}
 * để lần ghi sau tạo file mới sạch, không mất hẳn file cũ.
 * Không ĐỌC được (file bị khoá, thiếu quyền…) → ném lỗi: file vẫn tốt, coi là
 * hỏng thì lần ghi sau sẽ đè mất toàn bộ Preferences của người dùng.
 */
export function readPreferences(userDataDir: string): PreferencesObject {
  const file = getPreferencesPath(userDataDir)
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch (err) {
    if (errorCode(err) === 'ENOENT') return {}
    throw err
  }
  try {
    const parsed: unknown = JSON.parse(text)
    if (isPlainObject(parsed)) return parsed
    throw new Error('Preferences không phải JSON object')
  } catch (err) {
    log.warn('[prefs] Preferences hỏng, backup thành Preferences.bak:', file, err)
    try {
      renameSync(file, `${file}.bak`)
    } catch (renameErr) {
      // Backup không được cũng không chặn luồng chính; merge sẽ ghi đè file mới.
      log.warn('[prefs] Không backup được Preferences hỏng:', renameErr)
    }
    return {}
  }
}

/**
 * Deep-merge patch vào target (sửa tại chỗ):
 * - chỉ merge object thường với object thường;
 * - mảng (và mọi giá trị khác) thay nguyên;
 * - patch giá trị undefined = xoá key (dùng cho REVIEW D5).
 * Nhánh object mới tạo mà rỗng (chỉ chứa lệnh xoá key) thì không ghi vào,
 * tránh để lại cấu trúc rỗng kiểu { profile: { default_content_setting_values: {} } }.
 */
function deepMerge(target: PreferencesObject, patch: PreferencesObject): void {
  for (const key of Object.keys(patch)) {
    const value = patch[key]
    if (value === undefined) {
      delete target[key]
      continue
    }
    if (isPlainObject(value)) {
      const existing = target[key]
      if (isPlainObject(existing)) {
        deepMerge(existing, value)
      } else {
        const child: PreferencesObject = {}
        deepMerge(child, value)
        if (Object.keys(child).length > 0) target[key] = child
        else delete target[key]
      }
      continue
    }
    target[key] = value
  }
}

/**
 * Deep-merge patch vào Preferences rồi ghi atomic: ghi Preferences.tmp rồi
 * rename đè. Đọc/rename gặp file bị khoá → thử lại 3 lần
 * cách 200ms (AGENTS 4b.5). Tự tạo thư mục Default nếu chưa có.
 * Trả về object Preferences sau merge.
 */
export async function mergePreferences(
  userDataDir: string,
  patch: PreferencesObject
): Promise<PreferencesObject> {
  const defaultDir = join(userDataDir, 'Default')
  mkdirSync(defaultDir, { recursive: true })

  const current = await retryOnLocked(() => readPreferences(userDataDir), 200)
  deepMerge(current, patch)

  const file = getPreferencesPath(userDataDir)
  const tmp = `${file}.tmp`
  try {
    writeFileSync(tmp, JSON.stringify(current), 'utf8')
    await retryOnLocked(() => renameSync(tmp, file), 200)
  } catch (err) {
    try {
      rmSync(tmp, { force: true })
    } catch {
      // Dọn file tạm thất bại thì thôi, lỗi gốc quan trọng hơn.
    }
    throw err
  }
  return current
}

/**
 * Chặn vị trí (REVIEW D5): blocked → geolocation = 2 (Block);
 * không blocked → xoá key geolocation (trở về mặc định "Ask").
 * Luôn merge, không ghi đè cả Preferences.
 */
export async function setGeolocationBlocked(userDataDir: string, blocked: boolean): Promise<void> {
  await mergePreferences(userDataDir, {
    profile: {
      default_content_setting_values: {
        geolocation: blocked ? 2 : undefined
      }
    }
  })
}
