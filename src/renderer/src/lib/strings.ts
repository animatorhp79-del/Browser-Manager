import type { ProxyTestErrorCode } from '@shared/types'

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
    sourceLabel: 'Lọc theo nguồn profile',
    sourceAll: 'Mọi nguồn',
    sourceApp: 'App',
    sourceNative: 'Trình duyệt gốc',
    foundCount: (count: number): string => `${count} profile được tìm thấy`,
    createProfile: 'Tạo profile',
    searchPlaceholder: 'Tìm theo tên, ghi chú, Gmail...',
    hideEmails: 'Ẩn email',
    showEmails: 'Hiện email',
    searchLabel: 'Tìm profile',
    filterLabel: 'Lọc theo trạng thái',
    filterAll: 'Tất cả',
    filterRunning: 'Đang mở',
    filterClosed: 'Đã đóng'
  },
  statusBar: {
    runningCount: (count: number): string => `${count} profile đang mở`,
    notInstalled: (name: string): string => `${name} chưa cài đặt`,
    openBrowserSettings: 'Mở cài đặt trình duyệt',
    devTools: 'Mở DevTools (bản dev)'
  },
  settings: {
    title: 'Cài đặt',
    appearance: 'Giao diện',
    themeDark: 'Tối',
    themeLight: 'Sáng',
    browsers: 'Trình duyệt',
    installed: 'Đã cài',
    notInstalled: 'Chưa cài',
    notChecked: 'Chưa kiểm tra',
    noExePath: 'Chưa tìm thấy đường dẫn',
    recheck: 'Kiểm tra lại',
    checking: 'Đang kiểm tra...',
    redetectDone: (installed: number, total: number): string =>
      `Đã kiểm tra lại: ${installed}/${total} trình duyệt đã cài`,
    data: 'Dữ liệu',
    openFolder: 'Mở thư mục',
    profilesSize: 'Dung lượng thư mục profile',
    calculating: 'Đang tính…',
    approximateNote: '(gần đúng)',
    sizeFailed: 'Không tính được',
    loading: 'Đang tải…',
    loadFailed: 'Không đọc được',
    about: 'Về ứng dụng',
    openLogFolder: 'Mở thư mục log'
  },
  profile: {
    emptyTitle: 'Chưa có profile nào',
    emptyDescription: 'Bắt đầu bằng cách tạo profile đầu tiên của bạn.',
    createFirst: 'Tạo profile đầu tiên',
    noMatchTitle: 'Không tìm thấy profile phù hợp',
    noMatchDescription: 'Thử thay đổi từ khoá tìm kiếm hoặc bộ lọc trạng thái.',
    clearFilter: 'Xoá bộ lọc',
    open: 'Mở',
    close: 'Đóng',
    closedToast: (name: string): string => `Profile "${name}" đã đóng`,
    proxyLostToast: (name: string): string =>
      `Profile "${name}" mất kết nối proxy xác thực. Hãy đóng và mở lại.`,
    proxyLostBadge: 'Mất proxy',
    proxyLostHint:
      'Proxy xác thực đã ngắt vì app khởi động lại. Hãy đóng và mở lại profile để kết nối lại.',
    edit: 'Sửa profile',
    delete: 'Xoá profile',
    noProxy: 'Không dùng proxy',
    noNotes: 'Chưa có ghi chú',
    browserNotInstalled: 'Trình duyệt chưa được cài đặt',
    browserNotInstalledOnMachine: (name: string): string =>
      `${name} chưa được cài đặt trên máy tính`,
    createTitle: 'Tạo profile mới tại thư mục app',
    editTitle: 'Sửa profile',
    nameLabel: 'Tên profile',
    namePlaceholder: 'VD: Marketing FB #1',
    browserLabel: 'Trình duyệt',
    browserLocked: 'Không thể đổi trình duyệt sau khi tạo',
    proxyLabel: 'Proxy',
    addProxy: '+ Thêm proxy mới',
    proxyMissing: 'Proxy không còn tồn tại',
    notesLabel: 'Ghi chú',
    notesPlaceholder: 'Thông tin thêm về profile này...',
    optionsLabel: 'Tuỳ chọn mặc định',
    incognitoTitle: 'Mở ở chế độ ẩn danh',
    incognitoDesc: 'Mặc định khi mở profile này',
    blockLocationTitle: 'Chặn truy cập vị trí',
    blockLocationDesc: 'Chặn website đọc GPS',
    createSubmit: 'Tạo profile',
    saveSubmit: 'Lưu thay đổi',
    createdToast: (name: string): string => `Đã tạo profile "${name}"`,
    updatedToast: (name: string): string => `Đã cập nhật profile "${name}"`,
    deleteTitle: (name: string): string => `Xoá profile "${name}"?`,
    deleteMessage:
      'Toàn bộ dữ liệu trình duyệt (cookie, lịch sử, đăng nhập) của profile này sẽ bị xoá vĩnh viễn.',
    deleteConfirm: 'Xoá',
    deletedToast: (name: string): string => `Đã xoá profile "${name}"`,
    fieldErrors: {
      name: 'Tên profile không được để trống và tối đa 80 ký tự.',
      browserId: 'Trình duyệt không hợp lệ.',
      notes: 'Ghi chú tối đa 500 ký tự.',
      proxyId: 'Proxy không hợp lệ.',
      incognitoDefault: 'Tuỳ chọn ẩn danh không hợp lệ.',
      blockLocationDefault: 'Tuỳ chọn chặn vị trí không hợp lệ.'
    } as Record<string, string>
  },
  browserNames: {
    chrome: 'Google Chrome',
    edge: 'Microsoft Edge',
    coccoc: 'Cốc Cốc'
  },
  proxy: {
    optionLabel: (name: string, host: string, port: number, type: string): string =>
      `${name} — ${host}:${port} (${type.toUpperCase()})`,
    managerTitle: 'Quản lý proxy',
    savedCount: (count: number): string => `${count} proxy đã lưu`,
    emptyList: 'Chưa có proxy nào',
    addNew: 'Thêm proxy mới',
    close: 'Đóng',
    formCreateTitle: 'Thêm proxy mới',
    formEditTitle: 'Sửa proxy',
    nameLabel: 'Tên',
    namePlaceholder: 'VD: US East',
    typeLabel: 'Loại',
    hostLabel: 'Host',
    hostPlaceholder: 'VD: 103.45.12.88 hoặc dán host:port:user:pass',
    portLabel: 'Port',
    authLabel: 'Xác thực (tuỳ chọn)',
    usernameLabel: 'Username',
    passwordLabel: 'Password',
    passwordSavedPlaceholder: '••••••• (đã lưu)',
    showPassword: 'Hiện mật khẩu',
    hidePassword: 'Ẩn mật khẩu',
    clearPassword: 'Xoá mật khẩu',
    passwordWillClear: 'Mật khẩu đã lưu sẽ bị xoá khi bấm Lưu.',
    test: 'Test kết nối',
    testing: 'Đang kiểm tra...',
    testSuccess: (ip: string, country: string | undefined, latencyMs: number | undefined): string =>
      [
        'Kết nối thành công',
        `IP: ${ip}`,
        country,
        latencyMs !== undefined ? `${latencyMs}ms` : undefined
      ]
        .filter((part) => part !== undefined && part !== '')
        .join(' • '),
    testFailed: (reason: string): string => `Kết nối thất bại • ${reason}`,
    testNeedPassword:
      'Proxy đã lưu mật khẩu nhưng cấu hình đang sửa khác bản đã lưu. Nhập lại mật khẩu để test cấu hình mới, hoặc lưu trước rồi test.',
    cancel: 'Huỷ',
    save: 'Lưu',
    delete: 'Xoá',
    createdToast: (name: string): string => `Đã tạo proxy "${name}"`,
    updatedToast: (name: string): string => `Đã cập nhật proxy "${name}"`,
    deletedToast: (name: string): string => `Đã xoá proxy "${name}"`,
    deleteTitle: (name: string): string => `Xoá proxy "${name}"?`,
    deleteMessage: 'Proxy này sẽ bị xoá khỏi danh sách đã lưu.',
    deleteMessageAffected: (count: number): string =>
      `${count} profile đang dùng proxy này sẽ chuyển về không dùng proxy.`,
    discardTitle: 'Bỏ thay đổi chưa lưu?',
    discardMessage: 'Bạn đang sửa dở proxy này. Các thay đổi chưa lưu sẽ mất.',
    discardConfirm: 'Bỏ thay đổi',
    lastTestOk: 'Test gần nhất: kết nối được',
    lastTestFail: 'Test gần nhất: không kết nối được',
    fieldErrors: {
      name: 'Tên proxy không được để trống và tối đa 80 ký tự.',
      type: 'Loại proxy không hợp lệ.',
      host: 'Host không hợp lệ (chỉ tên miền hoặc địa chỉ IP).',
      port: 'Cổng phải là số từ 1 đến 65535.',
      username: 'Có mật khẩu thì phải có username.',
      password: 'Mật khẩu không hợp lệ.',
      clearPassword: 'Tuỳ chọn xoá mật khẩu không hợp lệ.'
    } as Record<string, string>,
    socks4Password: 'SOCKS4 không hỗ trợ mật khẩu. Hãy xoá mật khẩu hoặc chọn SOCKS5.',
    usernameColon: 'Username của proxy HTTP/HTTPS không được chứa dấu ":".',
    // Mã lỗi test proxy (REVIEW D12) → tiếng Việt; S13 hiển thị kèm detail nếu cần.
    testErrors: {
      REFUSED: 'Proxy từ chối kết nối',
      TIMEOUT: 'Proxy không phản hồi (quá thời gian chờ)',
      AUTH_FAILED: 'Sai tên đăng nhập hoặc mật khẩu proxy',
      NOT_FOUND: 'Không tìm thấy host',
      SOCKS_AUTH_FAILED: 'Xác thực SOCKS thất bại',
      BAD_RESPONSE: 'Proxy trả về dữ liệu không hợp lệ',
      OTHER: 'Không thể kết nối proxy'
    } satisfies Record<ProxyTestErrorCode, string>
  },
  launch: {
    title: (name: string): string => `Mở profile "${name}"`,
    browserLabel: 'Trình duyệt',
    proxyLabel: 'Proxy',
    noProxy: 'Không dùng proxy',
    proxyMissing: 'Proxy không còn tồn tại — sẽ mở không proxy',
    browserNotInstalled: (name: string): string =>
      `${name} chưa được cài đặt trên máy tính. Hãy cài trình duyệt rồi thử lại.`,
    incognitoTitle: 'Mở ở chế độ ẩn danh',
    incognitoDesc: 'Không lưu lịch sử và cookie sau khi đóng',
    blockLocationTitle: 'Chặn truy cập vị trí',
    blockLocationDesc: 'Chặn website đọc GPS',
    openNow: 'Mở ngay',
    cancel: 'Huỷ',
    openedToast: (name: string): string => `Profile "${name}" đã mở`,
    openedDetail: (
      browserName: string,
      pid: number,
      incognito: boolean,
      blockLocation: boolean
    ): string =>
      [
        browserName,
        `PID ${pid}`,
        incognito ? 'Ẩn danh' : undefined,
        blockLocation ? 'Chặn vị trí' : undefined
      ]
        .filter((part) => part !== undefined)
        .join(' • '),
    shiftClickHint: 'Bấm Mở để chọn tuỳ chọn • Shift + bấm để mở ngay với tuỳ chọn mặc định'
  },
  account: {
    label: 'Gmail',
    loading: 'Đang đọc tài khoản...',
    none: 'Chưa thấy Gmail',
    unreadable: 'Chưa đọc được tài khoản',
    unsupported: (browserName: string): string => `${browserName} không cho biết Gmail`
  },
  native: {
    badgeApp: 'App',
    badgeNative: 'Trình duyệt gốc',
    proxyLocked: 'Proxy: dùng tiện ích trong trình duyệt',
    detail: 'Chi tiết',
    shiftClickHint: 'Bấm Mở để chọn tuỳ chọn • Shift + bấm để mở ngay cửa sổ thường',
    closeHint: 'Đóng mọi cửa sổ của profile này, kể cả cửa sổ ẩn danh',
    unreadableToast: (names: string): string =>
      `Không đọc được danh sách profile gốc của ${names}. Hãy thử lại sau.`,
    openedToast: (name: string): string => `Profile "${name}" đã mở`,
    openedDetail: (browserName: string, incognito: boolean): string =>
      incognito ? `${browserName} • Ẩn danh` : browserName,
    launchTitle: (name: string): string => `Mở profile "${name}"`,
    detailTitle: (name: string): string => `Chi tiết profile "${name}"`,
    nameLabel: 'Tên profile',
    renameHint: 'Đổi tên trong trình duyệt',
    browserLabel: 'Trình duyệt',
    notesLabel: 'Ghi chú',
    notesPlaceholder: 'Thông tin thêm về profile này...',
    noNotes: 'Chưa có ghi chú',
    proxyLabel: 'Proxy',
    proxyLockedValue: 'Dùng tiện ích trong trình duyệt',
    blockLocationLabel: 'Chặn vị trí',
    blockLocationLockedValue: 'Bật trong cài đặt quyền trang web của trình duyệt',
    lockedTitle: 'Giới hạn của profile gốc',
    lockedPoints: [
      'Mọi profile gốc của một trình duyệt chạy chung một tiến trình nên app không gán proxy riêng được.',
      'Cần proxy: cài tiện ích quản lý proxy từ cửa hàng tiện ích ngay trong profile đó, hoặc tạo profile App để dùng proxy của app.',
      'Lưu ý: tiện ích có thể không chặn lộ IP thật qua WebRTC, và thường không chạy trong cửa sổ ẩn danh nếu chưa được cho phép.',
      'Chặn vị trí: bật trong cài đặt quyền trang web của trình duyệt.'
    ],
    saveNotes: 'Lưu ghi chú',
    notesSavedToast: (name: string): string => `Đã lưu ghi chú cho profile "${name}"`,
    notesTooLong: 'Ghi chú tối đa 500 ký tự.',
    cancel: 'Huỷ',
    openNow: 'Mở ngay',
    incognitoTitle: 'Mở ở chế độ ẩn danh',
    incognitoDesc: 'Không lưu lịch sử và cookie sau khi đóng'
  },
  toast: {
    close: 'Đóng thông báo'
  },
  confirm: {
    cancel: 'Huỷ',
    defaultConfirm: 'Xác nhận'
  },
  shortcuts: {
    createProfile: 'Tạo profile (Ctrl+N)',
    search: 'Tìm profile (Ctrl+F)',
    manageProxy: 'Quản lý proxy (Ctrl+P)'
  },
  errorBoundary: {
    title: 'Đã xảy ra lỗi',
    description: 'Ứng dụng gặp lỗi không mong muốn. Hãy tải lại để tiếp tục sử dụng.',
    reload: 'Tải lại'
  },
  error: {
    unknown: 'Đã xảy ra lỗi không xác định',
    // SPEC §9 + REVIEW "Error code bổ sung". {name}/{reason}/{err}/{field}
    // được thay bằng params trong lib/errors.ts; thiếu param thì bỏ trống.
    messages: {
      BROWSER_NOT_INSTALLED: 'Trình duyệt {name} chưa được cài đặt trên máy tính.',
      PROFILE_ALREADY_RUNNING: 'Profile này đang được mở. Vui lòng đóng trước khi mở lại.',
      PROFILE_IS_RUNNING: 'Không thể xoá profile đang mở. Hãy đóng trình duyệt trước.',
      PROXY_TEST_FAILED: 'Không thể kết nối proxy: {reason}',
      DIR_PERMISSION_DENIED:
        'Không truy cập được thư mục. Hãy đóng chương trình đang dùng thư mục này rồi thử lại.',
      DB_CORRUPTED: 'Cơ sở dữ liệu bị lỗi. Ứng dụng sẽ tạo lại dữ liệu mới.',
      SPAWN_FAILED: 'Không thể khởi chạy trình duyệt: {err}',
      PROFILE_NOT_FOUND: 'Không tìm thấy profile.',
      NATIVE_PROFILE_NOT_FOUND:
        'Không tìm thấy profile này trong trình duyệt. Có thể nó đã bị xoá.',
      NATIVE_LIST_UNREADABLE: 'Không đọc được danh sách profile của trình duyệt. Hãy thử lại sau.',
      NATIVE_CLOSE_PENDING:
        'Còn cửa sổ chưa đóng, có thể trình duyệt đang hỏi bạn xác nhận. Hãy xem cửa sổ trình duyệt đó.',
      PROFILE_CLOSE_FAILED: 'Không đóng được trình duyệt. Hãy tự đóng cửa sổ trình duyệt đó.',
      PROXY_NOT_FOUND: 'Không tìm thấy proxy.',
      VALIDATION_ERROR: 'Dữ liệu không hợp lệ: {field}',
      PROXY_FORWARDER_FAILED: 'Không thể khởi tạo proxy xác thực: {reason}',
      ENCRYPTION_UNAVAILABLE:
        'Hệ điều hành không hỗ trợ mã hoá an toàn, không thể lưu mật khẩu proxy.',
      UNKNOWN: 'Đã xảy ra lỗi không xác định: {err}'
    },
    // Tên trường trong VALIDATION_ERROR → tiếng Việt hiển thị cho người dùng.
    fields: {
      // 'input' = cả gói dữ liệu sai dạng, không phải một ô nào → chỉ hiện "Dữ liệu không hợp lệ".
      input: '',
      settings: 'Cài đặt',
      name: 'Tên',
      notes: 'Ghi chú',
      host: 'Host',
      port: 'Cổng',
      browserId: 'Trình duyệt',
      type: 'Loại proxy',
      username: 'Tên đăng nhập',
      password: 'Mật khẩu',
      theme: 'Giao diện',
      incognito: 'Ẩn danh',
      blockLocation: 'Chặn vị trí',
      incognitoDefault: 'Ẩn danh',
      blockLocationDefault: 'Chặn vị trí',
      clearPassword: 'Xoá mật khẩu',
      proxyId: 'Proxy',
      profileId: 'Profile',
      dirName: 'Thư mục profile',
      userDataDir: 'Thư mục dữ liệu',
      id: 'Mã',
      search: 'Tìm kiếm'
    }
  }
} as const
