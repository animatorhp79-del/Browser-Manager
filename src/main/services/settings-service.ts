import type { AppSettings } from '@shared/types'
import { validateSettingsPatch } from '@shared/validation'
import * as settingsRepo from '../db/repos/settings.repo'
import * as log from '../utils/log'

const SETTINGS_KEY = 'appSettings'
const FALLBACK_SETTINGS: AppSettings = { theme: 'dark', hideEmails: false }

/**
 * Đọc cài đặt từ DB. DB chưa mở được hoặc giá trị lưu không hợp lệ
 * thì dùng mặc định — main cần theme trước khi tạo cửa sổ (REVIEW D10)
 * nên hàm này không được ném lỗi.
 */
export function getSettings(): AppSettings {
  try {
    const stored = settingsRepo.get<unknown>(SETTINGS_KEY, {})
    return { ...FALLBACK_SETTINGS, ...validateSettingsPatch(stored) }
  } catch (err) {
    log.warn('[settings] Không đọc được cài đặt trong DB, dùng mặc định:', err)
    return { ...FALLBACK_SETTINGS }
  }
}

/** Kiểm tra patch từ renderer (không tin cậy, AGENTS 4b.3) rồi ghi DB. */
export function updateSettings(input: unknown): AppSettings {
  const patch = validateSettingsPatch(input)
  const merged: AppSettings = { ...getSettings(), ...patch }
  settingsRepo.set(SETTINGS_KEY, merged)
  return merged
}
