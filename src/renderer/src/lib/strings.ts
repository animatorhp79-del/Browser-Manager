export const STRINGS = {
  app: {
    name: 'Browser Manager',
    minimize: 'Thu nhỏ',
    maximize: 'Phóng to',
    restore: 'Khôi phục',
    close: 'Đóng'
  },
  ui: {
    loading: 'Đang tải',
    close: 'Đóng',
    statusRunning: 'Đang mở',
    statusStopped: 'Đã đóng'
  },
  sidebar: {
    browsers: 'Trình duyệt',
    all: 'Tất cả',
    proxy: 'Proxy',
    manageProxy: 'Quản lý proxy',
    settings: 'Cài đặt',
    notInstalled: 'Chưa cài đặt',
    themeDark: 'Tối',
    themeLight: 'Sáng',
    toggleTheme: 'Chuyển đổi giao diện Sáng / Tối'
  },
  header: {
    allProfiles: 'Tất cả profile',
    foundCount: (count: number): string => `${count} profile được tìm thấy`,
    createProfile: 'Tạo profile',
    searchPlaceholder: 'Tìm theo tên, ghi chú...',
    searchLabel: 'Tìm profile',
    filterLabel: 'Lọc theo trạng thái',
    filterAll: 'Tất cả',
    filterRunning: 'Đang mở',
    filterClosed: 'Đã đóng'
  },
  statusBar: {
    runningCount: (count: number): string => `${count} profile đang mở`,
    notInstalled: (name: string): string => `${name} chưa cài đặt`
  },
  profile: {
    emptyTitle: 'Chưa có profile nào',
    emptyDescription: 'Tạo profile đầu tiên để bắt đầu quản lý các tài khoản trình duyệt.',
    createFirst: 'Tạo profile đầu tiên'
  },
  proxy: {},
  launch: {},
  toast: {},
  error: {}
} as const
