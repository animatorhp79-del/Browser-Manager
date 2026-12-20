import type {
  AppInfo,
  AppSettings,
  BrowserInfo,
  CreateProfileInput,
  DataSize,
  GoogleAccounts,
  LaunchOptions,
  NativeLaunchOptions,
  NativeNotesInput,
  NativeProfileRef,
  NativeProfileList,
  Profile,
  ProfileFilter,
  ProfileStatus,
  Proxy,
  ProxyInput,
  ProxyTestResult,
  RendererErrorReport,
  Theme,
  UpdateProfileInput
} from './types'

/** Channel ipcMain.handle — prefix browsers/profiles/proxies/app/window (REVIEW B9). */
export const IPC = {
  browsers: {
    detect: 'browsers:detect',
    list: 'browsers:list'
  },
  profiles: {
    list: 'profiles:list',
    get: 'profiles:get',
    create: 'profiles:create',
    update: 'profiles:update',
    delete: 'profiles:delete',
    launch: 'profiles:launch',
    close: 'profiles:close',
    statuses: 'profiles:statuses',
    listNative: 'profiles:list-native',
    launchNative: 'profiles:launch-native',
    closeNative: 'profiles:close-native',
    updateNativeNotes: 'profiles:update-native-notes',
    googleAccounts: 'profiles:google-accounts'
  },
  proxies: {
    list: 'proxies:list',
    create: 'proxies:create',
    update: 'proxies:update',
    delete: 'proxies:delete',
    test: 'proxies:test',
    testDraft: 'proxies:test-draft'
  },
  app: {
    openDataFolder: 'app:open-data-folder',
    getVersion: 'app:get-version',
    getSettings: 'app:get-settings',
    setSettings: 'app:set-settings',
    getStartupWarnings: 'app:get-startup-warnings',
    getDataSize: 'app:getDataSize',
    getAppInfo: 'app:getAppInfo',
    openLogFolder: 'app:openLogFolder',
    logRendererError: 'app:logRendererError'
  },
  window: {
    minimize: 'window:minimize',
    toggleMaximize: 'window:toggle-maximize',
    close: 'window:close',
    isMaximized: 'window:is-maximized',
    toggleDevTools: 'window:toggleDevTools'
  }
} as const

/** Event main → renderer. */
export const EVENTS = {
  profileStatusChanged: 'profile:status-changed',
  profileLaunched: 'profile:launched',
  profileClosed: 'profile:closed',
  profileProxyLost: 'profile:proxy-lost',
  nativeStatusChanged: 'profile:native-status-changed',
  browsersUpdated: 'browsers:updated',
  windowMaximizedChanged: 'window:maximized-changed'
} as const

export type EventChannel = (typeof EVENTS)[keyof typeof EVENTS]

export interface EventPayloads {
  [EVENTS.profileStatusChanged]: ProfileStatus
  [EVENTS.profileLaunched]: { profileId: string; pid: number }
  [EVENTS.profileClosed]: { profileId: string }
  /** Profile mồ côi dùng proxy xác thực: forwarder đã mất theo app cũ (C6). */
  [EVENTS.profileProxyLost]: { profileId: string }
  /** Toàn bộ khoá profile gốc đang mở (nativeStatusKey), gửi khi có thay đổi. */
  [EVENTS.nativeStatusChanged]: { running: string[] }
  [EVENTS.browsersUpdated]: BrowserInfo[]
  [EVENTS.windowMaximizedChanged]: { isMaximized: boolean }
}

/**
 * Bề mặt window.api (SPEC 6.7, đã chỉnh theo prompt S03):
 * thêm window.*, app.getSettings/setSettings thay setTheme,
 * profiles.statuses() trả Record<string, ProfileStatus>,
 * on() chỉ nhận channel thuộc EVENTS.
 * Preload thật implement ở S05; preload unwrap IpcResult và throw lại AppError (REVIEW C10).
 */
export interface Api {
  /** Theme main đọc từ DB trước khi tạo cửa sổ (REVIEW D10) — giá trị đồng bộ. */
  initialTheme: Theme
  browsers: {
    detect(): Promise<BrowserInfo[]>
    list(): Promise<BrowserInfo[]>
  }
  profiles: {
    list(filter?: ProfileFilter): Promise<Profile[]>
    get(id: string): Promise<Profile | null>
    create(input: CreateProfileInput): Promise<Profile>
    update(id: string, patch: UpdateProfileInput): Promise<Profile>
    delete(id: string): Promise<void>
    launch(opts: LaunchOptions): Promise<{ pid: number }>
    close(id: string): Promise<void>
    statuses(): Promise<Record<string, ProfileStatus>>
    /** Profile gốc của trình duyệt (S21): chỉ đọc Local State, không qua bảng profiles. */
    listNative(): Promise<NativeProfileList>
    launchNative(opts: NativeLaunchOptions): Promise<{ pid: number }>
    /** Đóng mọi cửa sổ của đúng profile gốc này, không đụng profile khác. */
    closeNative(ref: NativeProfileRef): Promise<void>
    updateNativeNotes(input: NativeNotesInput): Promise<void>
    /** Email Google đang đăng nhập của các profile Chrome (S22); chỉ để hiển thị. */
    googleAccounts(): Promise<GoogleAccounts>
  }
  proxies: {
    list(): Promise<Proxy[]>
    create(input: ProxyInput): Promise<Proxy>
    update(id: string, patch: ProxyInput): Promise<Proxy>
    /** Xoá proxy, trả số profile bị gỡ proxy (FK SET NULL) để renderer báo (S11). */
    delete(id: string): Promise<{ affectedProfiles: number }>
    test(id: string): Promise<ProxyTestResult>
    /** Test proxy chưa lưu (form tạo/sửa ở S13) — không ghi DB. */
    testDraft(input: ProxyInput): Promise<ProxyTestResult>
  }
  app: {
    openDataFolder(): Promise<void>
    getVersion(): Promise<string>
    getSettings(): Promise<AppSettings>
    setSettings(settings: Partial<AppSettings>): Promise<AppSettings>
    /** Mã cảnh báo lúc khởi động (vd DB_CORRUPTED ở S04) để renderer hiện toast. */
    getStartupWarnings(): Promise<string[]>
    /** Dung lượng thư mục profiles, tính async ở main (S17). */
    getDataSize(): Promise<DataSize>
    getAppInfo(): Promise<AppInfo>
    openLogFolder(): Promise<void>
    /** Ghi lỗi render (ErrorBoundary S18) vào log file ở main. */
    logRendererError(report: RendererErrorReport): Promise<void>
  }
  window: {
    minimize(): Promise<void>
    toggleMaximize(): Promise<void>
    close(): Promise<void>
    isMaximized(): Promise<boolean>
    /** Chỉ đăng ký handler khi !app.isPackaged (S17, SPEC 4.10). */
    toggleDevTools(): Promise<void>
  }
  on<C extends EventChannel>(channel: C, handler: (payload: EventPayloads[C]) => void): () => void
}
