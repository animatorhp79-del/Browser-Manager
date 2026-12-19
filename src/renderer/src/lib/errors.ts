import type { ErrorCode } from '@shared/errors'
import { STRINGS } from './strings'
import { pushToast } from '../stores/useToastStore'

const MESSAGES: Partial<Record<ErrorCode, string>> = STRINGS.error.messages
const FIELDS: Record<string, string> = STRINGS.error.fields

/** Chỉ tra khoá khai báo thật; code 'constructor' không được lấy nhầm hàm của Object.prototype. */
function lookup(table: Partial<Record<string, string>>, key: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * Map lỗi từ preload ({ code, params } — REVIEW C10) sang câu tiếng Việt
 * (SPEC §9 + REVIEW bổ sung, bảng trong lib/strings.ts).
 * Lỗi lạ (null, string, Error thường, code không có trong bảng)
 * → câu chung, không bao giờ ném lỗi.
 */
export function errorMessage(err: unknown): string {
  if (!isRecord(err) || typeof err.code !== 'string') return STRINGS.error.unknown
  const template = lookup(MESSAGES, err.code)
  if (template === undefined) return STRINGS.error.unknown

  const params = isRecord(err.params) ? err.params : {}
  const filled = template.replace(/\{(\w+)\}/g, (_match, key: string) => {
    const value = params[key]
    if (value === undefined || value === null) return ''
    const text = String(value)
    // VALIDATION_ERROR: tên trường kỹ thuật → tiếng Việt (port → Cổng).
    if (key === 'field') return lookup(FIELDS, text) ?? text
    return text
  })
  // Thiếu param: bỏ dấu hai chấm/chấm thừa ở cuối, không hiện "{field}" nguyên văn.
  return (
    filled
      .replace(/\s+/g, ' ')
      .replace(/[:\s]+$/, '')
      .trim() || STRINGS.error.unknown
  )
}

/** Hiện lỗi thành toast error (không tự tắt, người dùng tự đóng). */
export function toastError(err: unknown): void {
  pushToast({ type: 'error', title: errorMessage(err) })
}
