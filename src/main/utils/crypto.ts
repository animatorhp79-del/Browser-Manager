import { safeStorage } from 'electron'
import { AppError } from '@shared/errors'
import * as log from './log'

// Mã hoá mật khẩu proxy bằng safeStorage của Electron (DPAPI trên Windows, S11).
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
