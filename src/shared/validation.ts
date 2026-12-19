import { AppError } from './errors'
import {
  BROWSER_IDS,
  PROXY_TYPES,
  type AppSettings,
  type BrowserId,
  type CreateProfileInput,
  type ProxyInput,
  type UpdateProfileInput
} from './types'

// Luật REVIEW C8. Hàm thuần, không phụ thuộc Electron — dùng cả main (nguồn sự thật) lẫn renderer.
// Dữ liệu IPC từ renderer là KHÔNG tin cậy: kiểm typeof trước, sai kiểu → VALIDATION_ERROR (không rơi vào UNKNOWN).

const NAME_MAX = 80
const NOTES_MAX = 500

function fail(field: string): never {
  throw new AppError('VALIDATION_ERROR', { field })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function checkName(value: unknown): void {
  if (typeof value !== 'string') fail('name')
  const length = value.trim().length
  if (length < 1 || length > NAME_MAX) fail('name')
}

function checkNotes(value: unknown): void {
  if (typeof value !== 'string' || value.length > NOTES_MAX) fail('notes')
}

function checkBoolean(value: unknown, field: string): void {
  if (typeof value !== 'boolean') fail(field)
}

function checkNullableString(value: unknown, field: string): void {
  if (value !== null && typeof value !== 'string') fail(field)
}

function checkOneOf(value: unknown, allowed: readonly string[], field: string): void {
  if (typeof value !== 'string' || !allowed.includes(value)) fail(field)
}

/** Các trường tùy chọn dùng chung cho tạo và sửa profile. */
function checkOptionalProfileFields(input: Record<string, unknown>): void {
  if (input.notes !== undefined) checkNotes(input.notes)
  if (input.proxyId !== undefined) checkNullableString(input.proxyId, 'proxyId')
  if (input.incognitoDefault !== undefined) checkBoolean(input.incognitoDefault, 'incognitoDefault')
  if (input.blockLocationDefault !== undefined) {
    checkBoolean(input.blockLocationDefault, 'blockLocationDefault')
  }
}

/** Tạo profile: bắt buộc name + browserId hợp lệ. */
export function validateCreateProfileInput(input: unknown): asserts input is CreateProfileInput {
  if (!isRecord(input)) fail('input')
  checkName(input.name)
  checkOneOf(input.browserId, BROWSER_IDS, 'browserId')
  checkOptionalProfileFields(input)
}

/** Sửa profile: mọi trường tùy chọn; không cho đổi browserId/userDataDir. */
export function validateUpdateProfileInput(input: unknown): asserts input is UpdateProfileInput {
  if (!isRecord(input)) fail('input')
  if (input.browserId !== undefined) fail('browserId')
  if (input.userDataDir !== undefined) fail('userDataDir')
  if (input.name !== undefined) checkName(input.name)
  checkOptionalProfileFields(input)
}

/** Tạo/sửa proxy (form luôn gửi đủ trường). */
export function validateProxyInput(input: unknown): asserts input is ProxyInput {
  if (!isRecord(input)) fail('input')
  checkName(input.name)
  checkOneOf(input.type, PROXY_TYPES, 'type')
  if (typeof input.host !== 'string' || input.host.length === 0 || /\s/.test(input.host)) {
    fail('host')
  }
  const port = input.port
  if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535) {
    fail('port')
  }
  if (input.username !== undefined) checkNullableString(input.username, 'username')
  if (input.password !== undefined) checkNullableString(input.password, 'password')
  if (input.clearPassword !== undefined) checkBoolean(input.clearPassword, 'clearPassword')
}

/** Bộ lọc danh sách profile (S09): chỉ lấy browserId/search hợp lệ; status bỏ qua (renderer tự lọc). */
export function validateProfileFilter(input: unknown): { browserId?: BrowserId; search?: string } {
  // preload luôn truyền filter kể cả khi undefined; qua IPC có thể thành null.
  if (input === undefined || input === null) return {}
  if (!isRecord(input)) fail('input')
  const filter: { browserId?: BrowserId; search?: string } = {}
  if (input.browserId !== undefined) {
    checkOneOf(input.browserId, BROWSER_IDS, 'browserId')
    filter.browserId = input.browserId as BrowserId
  }
  if (input.search !== undefined) {
    if (typeof input.search !== 'string') fail('search')
    filter.search = input.search
  }
  return filter
}

/** Patch settings (S05): chỉ nhận key đã biết; theme ∈ 'dark'|'light'. */
export function validateSettingsPatch(input: unknown): Partial<AppSettings> {
  if (!isRecord(input)) fail('settings')
  for (const key of Object.keys(input)) {
    if (key !== 'theme') fail(key)
  }
  // Bỏ key undefined để khi merge không ghi đè mất giá trị đang lưu.
  if (input.theme === undefined) return {}
  checkOneOf(input.theme, ['dark', 'light'], 'theme')
  return { theme: input.theme as AppSettings['theme'] }
}
