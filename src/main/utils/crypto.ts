import { safeStorage } from 'electron'
import { AppError } from '@shared/errors'
import * as log from './log'

// Mã hoá mật khẩu proxy bằng safeStorage của Electron (DPAPI trên Windows, S11).
// Khoá mã hoá nằm trong file "Local State" cùng thư mục dữ liệu, KHÔNG nằm trong DB: chỉ chép
// browser-manager.db đi nơi khác thì không giải mã được. Lần mở app đầu tiên, Chromium ghi khoá
// xuống đĩa sau ~10s (hoặc khi thoát bằng app.quit()); bị kill / app.exit() trước đó thì mật khẩu
// vừa lưu thành không giải mã được → decryptPassword trả null, người dùng phải nhập lại.
// Chỉ gọi sau app ready. Không bao giờ log mật khẩu hay chuỗi đã mã hoá (AGENTS 4b.10).

export function isEncryptionAvailable(): boolean {
  return safeStorage.isEncryptionAvailable()
}

/** Mã hoá mật khẩu → base64 để lưu DB. Không khả dụng → ENCRYPTION_UNAVAILABLE. */
export function encryptPassword(plain: string): string {
  if (!isEncryptionAvailable()) {
    throw new AppError('ENCRYPTION_UNAVAILABLE')
  }
  return safeStorage.encryptString(plain).toString('base64')
}

/**
 * Giải mã mật khẩu từ base64 trong DB.
 * Lỗi (vd copy DB sang máy/tài khoản Windows khác, dữ liệu hỏng) → null + log warn,
 * không crash app. Chỉ log thông điệp lỗi, không log chuỗi mã hoá.
 */
export function decryptPassword(enc: string): string | null {
  if (!enc) return null
  try {
    if (!isEncryptionAvailable()) {
      log.warn('safeStorage không khả dụng, không giải mã được mật khẩu proxy')
      return null
    }
    return safeStorage.decryptString(Buffer.from(enc, 'base64'))
  } catch (err) {
    log.warn(
      'Không giải mã được mật khẩu proxy (DB có thể từ máy khác):',
      err instanceof Error ? err.message : 'lỗi không xác định'
    )
    return null
  }
}
