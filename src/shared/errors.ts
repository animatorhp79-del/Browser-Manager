// Mã lỗi nghiệp vụ: SPEC §9 + REVIEW "Error code bổ sung".
// Main ném AppError, wrapHandler bọc thành IpcResult, renderer map sang tiếng Việt (S08).

export type ErrorCode =
  // SPEC §9
  | 'BROWSER_NOT_INSTALLED'
  | 'PROFILE_ALREADY_RUNNING'
  | 'PROFILE_IS_RUNNING'
  | 'PROXY_TEST_FAILED'
  | 'DIR_PERMISSION_DENIED'
  | 'DB_CORRUPTED'
  | 'SPAWN_FAILED'
  // REVIEW bổ sung
  | 'PROFILE_NOT_FOUND'
  | 'NATIVE_PROFILE_NOT_FOUND'
  | 'NATIVE_LIST_UNREADABLE'
  | 'PROFILE_CLOSE_FAILED'
  | 'NATIVE_CLOSE_PENDING'
  | 'PROXY_NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'PROXY_FORWARDER_FAILED'
  | 'ENCRYPTION_UNAVAILABLE'
  | 'UNKNOWN'

export type ErrorParams = Record<string, string | number>

export class AppError extends Error {
  readonly code: ErrorCode
  readonly params?: ErrorParams

  constructor(code: ErrorCode, params?: ErrorParams) {
    super(code)
    this.name = 'AppError'
    this.code = code
    this.params = params
  }
}

export type IpcResult<T> =
  { ok: true; data: T } | { ok: false; error: { code: ErrorCode; params?: ErrorParams } }
