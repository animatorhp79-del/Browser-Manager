// Hợp đồng dữ liệu dùng chung main ↔ preload ↔ renderer (S03).
// Renderer không bao giờ nhận password proxy đã giải mã (REVIEW D7).

export const BROWSER_IDS = ['chrome', 'edge', 'coccoc'] as const
export const PROXY_TYPES = ['http', 'https', 'socks4', 'socks5'] as const

export type BrowserId = (typeof BROWSER_IDS)[number]
export type ProxyType = (typeof PROXY_TYPES)[number]
export type Theme = 'dark' | 'light'

export interface BrowserInfo {
  id: BrowserId
  displayName: string
  installed: boolean
  exePath: string | null
  version: string | null
  lastCheckedAt: string | null
}

export interface ProxyLastTest {
  ok: boolean
  ip: string | null
  country: string | null
  latencyMs: number | null
  at: string
}

/** Proxy gửi sang renderer — KHÔNG có password, chỉ hasPassword (REVIEW D7). */
export interface Proxy {
  id: string
  name: string
  type: ProxyType
  host: string
  port: number
  username: string | null
  hasPassword: boolean
  lastTest: ProxyLastTest | null
  createdAt: string
  updatedAt: string
}

/**
 * Input tạo/sửa proxy.
 * Khi sửa: username undefined = giữ nguyên, '' hoặc null = xoá;
 * password rỗng/undefined = giữ nguyên; có giá trị = thay mới;
 * clearPassword = true = xoá mật khẩu (REVIEW D7).
 */
export interface ProxyInput {
  name: string
  type: ProxyType
  host: string
  port: number
  username?: string | null
  password?: string | null
  clearPassword?: boolean
}

export interface Profile {
  id: string
  name: string
  browserId: BrowserId
  proxyId: string | null
  notes: string
  userDataDir: string
  incognitoDefault: boolean
  blockLocationDefault: boolean
  createdAt: string
  updatedAt: string
  lastLaunchedAt: string | null
}

export interface CreateProfileInput {
  name: string
  browserId: BrowserId
  proxyId?: string | null
  notes?: string
  incognitoDefault?: boolean
  blockLocationDefault?: boolean
}

/**
 * Patch sửa profile. Không có userDataDir và browserId:
 * đổi browser sau khi tạo là KHÔNG cho phép (dữ liệu user-data-dir gắn với browser gốc).
 */
export type UpdateProfileInput = Partial<Omit<CreateProfileInput, 'browserId'>>

export interface ProfileFilter {
  browserId?: BrowserId
  status?: 'running' | 'closed'
  search?: string
}

export interface LaunchOptions {
  profileId: string
  incognito: boolean
  blockLocation: boolean
}

/**
 * Mã lỗi test proxy (REVIEW D12): main chỉ trả MÃ + detail gốc,
 * câu tiếng Việt nằm ở renderer (lib/strings.ts), S13 hiển thị.
 */
export type ProxyTestErrorCode =
  | 'REFUSED'
  | 'TIMEOUT'
  | 'AUTH_FAILED'
  | 'NOT_FOUND'
  | 'SOCKS_AUTH_FAILED'
  | 'BAD_RESPONSE'
  | 'OTHER'

export interface ProxyTestResult {
  ok: boolean
  ip?: string
  country?: string
  latencyMs?: number
  error?: ProxyTestErrorCode
  /** Thông báo gốc từ thư viện/hệ điều hành (đã che mật khẩu), để log/tooltip. */
  detail?: string
}

/** Profile gốc trong thư mục mặc định của trình duyệt (S21, REVIEW D16). */
export interface NativeProfile {
  browserId: BrowserId
  /** Tên thư mục trong User Data (Default, Profile 1…), không phải đường dẫn. */
  dirName: string
  name: string
  notes: string
  lastLaunchedAt: string | null
}

/** Danh sách profile gốc; unreadable = trình duyệt có Local State nhưng đọc/parse lỗi. */
export interface NativeProfileList {
  profiles: NativeProfile[]
  unreadable: BrowserId[]
  /** Khoá (nativeStatusKey) của các profile gốc đang có cửa sổ mở. */
  running: string[]
}

export interface NativeLaunchOptions {
  browserId: BrowserId
  dirName: string
  incognito: boolean
}

/** Chỉ đích danh 1 profile gốc. */
export interface NativeProfileRef {
  browserId: BrowserId
  dirName: string
}

export interface NativeNotesInput {
  browserId: BrowserId
  dirName: string
  notes: string
}

export interface ProfileStatus {
  profileId: string
  running: boolean
  pid: number | null
  /**
   * Profile đang chạy nhưng mất forwarder proxy xác thực (mồ côi sau khi app
   * khởi động lại — REVIEW C6): cần đóng và mở lại mới có proxy.
   */
  proxyLost?: boolean
}

export interface AppSettings {
  theme: Theme
  /** Che email trên thẻ profile (S22). */
  hideEmails: boolean
}

/**
 * Email Google đang đăng nhập theo profile Chrome (S22): app theo id, native theo nativeProfileKey.
 * null = không đọc được; [] = không thấy tài khoản nào. Edge/Cốc Cốc không có mục.
 */
export interface GoogleAccounts {
  app: Record<string, string[] | null>
  native: Record<string, string[] | null>
}

/** Thông tin ứng dụng cho Settings/StatusBar (S17). isDev = !app.isPackaged. */
export interface AppInfo {
  name: string
  version: string
  dataDir: string
  isDev: boolean
}

/** Dung lượng thư mục profiles (S17); approximate = tính chưa hết (timeout/file lỗi). */
export interface DataSize {
  bytes: number
  approximate: boolean
}

/**
 * Báo cáo lỗi render từ ErrorBoundary (S18) gửi qua app:logRendererError.
 * Chỉ message/stack/componentStack — main kiểm tra + cắt ngắn + che thông tin
 * xác thực trước khi ghi log, renderer không gửi kèm dữ liệu nào khác.
 */
export interface RendererErrorReport {
  message: string
  stack?: string
  componentStack?: string
}
