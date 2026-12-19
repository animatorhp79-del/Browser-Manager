// Chuỗi tiếng Việt phía main — ngoại lệ hợp lệ duy nhất của AGENTS 4b.4:
// hộp thoại native do main tự hiện (dialog.showMessageBox), renderer không
// tham gia. Mọi chuỗi hiển thị khác vẫn nằm ở renderer lib/strings.ts.

export const MAIN_STRINGS = {
  quitWithForwarders: {
    title: 'Thoát Browser Manager?',
    message: (count: number): string =>
      `Có ${count} profile dùng proxy xác thực đang mở, thoát app sẽ làm mất kết nối proxy của các profile đó. Vẫn thoát?`,
    stillQuit: 'Vẫn thoát',
    cancel: 'Huỷ'
  }
} as const
