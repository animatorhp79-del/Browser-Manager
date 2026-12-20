import { AppError } from './errors'
import {
  BROWSER_IDS,
  PROXY_TYPES,
  type AppSettings,
  type BrowserId,
  type CreateProfileInput,
  type LaunchOptions,
  type NativeLaunchOptions,
  type NativeNotesInput,
  type NativeProfileRef,
  type ProxyInput,
  type RendererErrorReport,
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

/** Tên miền (kể cả có dấu), IPv4, hoặc IPv6 trong ngoặc vuông: [2001:db8::1]. */
const HOST_PATTERN = /^(?:[\p{L}\p{N}._-]+|\[[0-9a-f.]*:[0-9a-f:.]+\])$/iu
const HOST_MAX = 253

/**
 * Host được ghép thẳng vào --proxy-server=type://host:port (S14) và URL upstream (S12/S16),
 * nên không nhận "http://…", "host:port", "user:pass@host", hay ";" "," (Chromium hiểu là
 * danh sách nhiều proxy). Dán cả chuỗi thì form S13 tự tách trước khi gửi.
 */
function checkHost(value: unknown): void {
  if (typeof value !== 'string' || value.length > HOST_MAX || !HOST_PATTERN.test(value)) {
    fail('host')
  }
}

/** Tạo/sửa proxy. name/type/host/port luôn bắt buộc; username/password bỏ trống được. */
export function validateProxyInput(input: unknown): asserts input is ProxyInput {
  if (!isRecord(input)) fail('input')
  checkName(input.name)
  checkOneOf(input.type, PROXY_TYPES, 'type')
  checkHost(input.host)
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
    if (key !== 'theme' && key !== 'hideEmails') fail(key)
  }
  // Bỏ key undefined để khi merge không ghi đè mất giá trị đang lưu.
  const patch: Partial<AppSettings> = {}
  if (input.theme !== undefined) {
    checkOneOf(input.theme, ['dark', 'light'], 'theme')
    patch.theme = input.theme as AppSettings['theme']
  }
  if (input.hideEmails !== undefined) {
    checkBoolean(input.hideEmails, 'hideEmails')
    patch.hideEmails = input.hideEmails as boolean
  }
  return patch
}

/** Tuỳ chọn mở profile (S14): profileId bắt buộc, incognito/blockLocation phải là boolean. */
export function validateLaunchOptions(input: unknown): LaunchOptions {
  if (!isRecord(input)) fail('input')
  if (typeof input.profileId !== 'string' || input.profileId.length === 0) fail('profileId')
  checkBoolean(input.incognito, 'incognito')
  checkBoolean(input.blockLocation, 'blockLocation')
  return {
    profileId: input.profileId,
    incognito: input.incognito as boolean,
    blockLocation: input.blockLocation as boolean
  }
}

/** Tên thư mục profile gốc: một đoạn tên đơn, không phải đường dẫn. */
function checkDirName(value: unknown): void {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > 255 ||
    value === '.' ||
    value === '..' ||
    /[/\\:]/.test(value)
  ) {
    fail('dirName')
  }
}

/** Mở profile gốc (S21): browserId hợp lệ, dirName là tên thư mục đơn. */
export function validateNativeLaunchOptions(input: unknown): NativeLaunchOptions {
  if (!isRecord(input)) fail('input')
  checkOneOf(input.browserId, BROWSER_IDS, 'browserId')
  checkDirName(input.dirName)
  checkBoolean(input.incognito, 'incognito')
  return {
    browserId: input.browserId as BrowserId,
    dirName: input.dirName as string,
    incognito: input.incognito as boolean
  }
}

/** Chỉ đích danh 1 profile gốc (đóng). */
export function validateNativeProfileRef(input: unknown): NativeProfileRef {
  if (!isRecord(input)) fail('input')
  checkOneOf(input.browserId, BROWSER_IDS, 'browserId')
  checkDirName(input.dirName)
  return { browserId: input.browserId as BrowserId, dirName: input.dirName as string }
}

/** Sửa ghi chú profile gốc (S21): ghi chú ≤ 500 ký tự như profile App. */
export function validateNativeNotesInput(input: unknown): NativeNotesInput {
  if (!isRecord(input)) fail('input')
  checkOneOf(input.browserId, BROWSER_IDS, 'browserId')
  checkDirName(input.dirName)
  checkNotes(input.notes)
  return {
    browserId: input.browserId as BrowserId,
    dirName: input.dirName as string,
    notes: input.notes as string
  }
}

export const RENDERER_ERROR_MESSAGE_MAX = 2000
export const RENDERER_ERROR_STACK_MAX = 8000

function checkOptionalErrorText(value: unknown, field: string, max: number): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.length > max) fail(field)
  return value
}

/**
 * Báo cáo lỗi render (S18): chỉ nhận đúng 3 trường chữ, có giới hạn độ dài.
 * Trường lạ bị từ chối để renderer không vô tình gửi kèm dữ liệu nhạy cảm
 * (vd cả object proxy) vào log file.
 */
export function validateRendererErrorReport(input: unknown): RendererErrorReport {
  if (!isRecord(input)) fail('input')
  for (const key of Object.keys(input)) {
    if (key !== 'message' && key !== 'stack' && key !== 'componentStack') fail(key)
  }
  if (
    typeof input.message !== 'string' ||
    input.message.length === 0 ||
    input.message.length > RENDERER_ERROR_MESSAGE_MAX
  ) {
    fail('message')
  }
  const stack = checkOptionalErrorText(input.stack, 'stack', RENDERER_ERROR_STACK_MAX)
  const componentStack = checkOptionalErrorText(
    input.componentStack,
    'componentStack',
    RENDERER_ERROR_STACK_MAX
  )
  return {
    message: input.message,
    ...(stack !== undefined ? { stack } : {}),
    ...(componentStack !== undefined ? { componentStack } : {})
  }
}
