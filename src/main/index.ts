import { app, dialog, shell, BrowserWindow, Menu } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import type { Theme } from '@shared/types'
import { openDb } from './db'
import { attachWindowEvents, registerIpc } from './ipc'
import { startProcessMonitor, stopProcessMonitor } from './services/process-monitor'
import { countForwarders, stopAllForwarders } from './services/proxy-forwarder'
import { getSettings } from './services/settings-service'
import { loadWindowState, saveWindowState } from './services/window-state'
import { MAIN_STRINGS } from './strings'
import * as log from './utils/log'

// Single instance (S17, REVIEW C4): lấy lock NGAY ĐẦU file — trước whenReady,
// trước openDb và trước process monitor. Instance thứ 2 không được đụng DB/log.
const gotSingleInstanceLock = app.requestSingleInstanceLock()

let mainWindow: BrowserWindow | null = null
/** Detect browser rồi báo renderer; gán trong whenReady sau registerIpc. */
let detectBrowsersAndNotify: (() => Promise<unknown>) | null = null
/** Đã xác nhận thoát: before-quit/window close lần sau không hỏi lại (C5). */
let isQuitting = false
/** Dialog hỏi thoát đang mở: không chồng dialog thứ hai. */
let quitDialogOpen = false

/**
 * Thoát app khi còn forwarder proxy xác thực (S16, REVIEW C5): browser vẫn
 * chạy tiếp (detached) nhưng mất kết nối proxy → hỏi trước. Huỷ = ở lại
 * (cửa sổ còn nguyên, monitor/forwarder chạy tiếp); Vẫn thoát = đóng hết
 * forwarder rồi app.quit() (không app.exit — safeStorage cần quit êm).
 */
async function confirmQuitWithForwarders(): Promise<void> {
  if (quitDialogOpen) return
  quitDialogOpen = true
  try {
    const strings = MAIN_STRINGS.quitWithForwarders
    const options: Electron.MessageBoxOptions = {
      type: 'warning',
      title: strings.title,
      message: strings.message(countForwarders()),
      buttons: [strings.stillQuit, strings.cancel],
      defaultId: 1,
      cancelId: 1
    }
    const { response } =
      mainWindow && !mainWindow.isDestroyed()
        ? await dialog.showMessageBox(mainWindow, options)
        : await dialog.showMessageBox(options)
    if (response !== 0) return // Huỷ: ở lại.
    isQuitting = true
    await stopAllForwarders()
    app.quit()
  } finally {
    quitDialogOpen = false
  }
}

function createWindow(theme: Theme): void {
  // Khôi phục kích thước/vị trí/maximize đã lưu (S17); hỏng/ngoài màn hình
  // thì loadWindowState đã xử lý (mặc định / căn giữa).
  const restored = loadWindowState()
  let isMaximized = restored.isMaximized
  mainWindow = new BrowserWindow({
    frame: false,
    ...(restored.x !== undefined && restored.y !== undefined
      ? { x: restored.x, y: restored.y }
      : {}),
    width: restored.width,
    height: restored.height,
    minWidth: 960,
    minHeight: 600,
    // Nền đúng theme đã lưu để không nháy màu lúc mở (REVIEW D10).
    backgroundColor: theme === 'dark' ? '#0B0D12' : '#F7F8FB',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Bản đóng gói tắt DevTools (S19): F12 không mở được.
      devTools: !app.isPackaged,
      // Preload đọc --bm-theme để expose initialTheme đồng bộ (REVIEW D10).
      additionalArguments: [`--bm-theme=${theme}`]
    }
  })

  attachWindowEvents(mainWindow)
  const win = mainWindow

  // Lưu window.bounds (S17): getNormalBounds để đang maximize vẫn nhớ kích
  // thước thường; debounce 500ms khi resize/move, lưu ngay khi close.
  let saveTimer: ReturnType<typeof setTimeout> | null = null
  const saveBounds = (): void => {
    if (win.isDestroyed()) return
    saveWindowState({ ...win.getNormalBounds(), isMaximized })
  }
  const scheduleSaveBounds = (): void => {
    if (saveTimer !== null) clearTimeout(saveTimer)
    saveTimer = setTimeout(saveBounds, 500)
  }
  win.on('resize', scheduleSaveBounds)
  win.on('move', scheduleSaveBounds)
  win.on('maximize', () => {
    isMaximized = true
    scheduleSaveBounds()
  })
  win.on('unmaximize', () => {
    isMaximized = false
    scheduleSaveBounds()
  })

  // Focus lại sau ≥ 60s không focus → kiểm tra lại browser (S17):
  // người dùng có thể vừa cài thêm Cốc Cốc trong lúc app ở nền.
  let blurredAt: number | null = null
  win.on('blur', () => {
    blurredAt = Date.now()
  })
  win.on('focus', () => {
    const blurredFor = blurredAt === null ? 0 : Date.now() - blurredAt
    blurredAt = null
    if (blurredFor >= 60_000 && detectBrowsersAndNotify !== null) {
      detectBrowsersAndNotify().catch((err: unknown) => {
        log.error('[detector] Lỗi khi kiểm tra lại sau focus:', err)
      })
    }
  })

  win.on('close', (event) => {
    // Lưu bounds trước cả khi hỏi thoát C5: Huỷ ở lại thì bounds đã lưu
    // vẫn đúng vị trí hiện tại, không hại gì.
    saveBounds()
    if (!isQuitting && countForwarders() > 0) {
      event.preventDefault()
      void confirmQuitWithForwarders()
    }
  })

  // maximize() tự hiện cửa sổ đang ẩn, nên phải đợi trang vẽ xong mới gọi,
  // không thì nháy một khung trống lúc mở app. once: chỉ khôi phục lúc mở.
  win.once('ready-to-show', () => {
    if (isMaximized) win.maximize()
    win.show()
  })

  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null
  })

  win.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
if (!gotSingleInstanceLock) {
  // Instance thứ 2: thoát ngay, không chạy phần còn lại (không mở DB/log/monitor).
  app.quit()
} else {
  // Mở app lần 2 → khôi phục + hiện + focus cửa sổ chính (C4).
  app.on('second-instance', () => {
    if (!app.isReady()) return
    const win = mainWindow
    if (win === null || win.isDestroyed()) {
      createWindow(getSettings().theme)
      return
    }
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  })

  app.whenReady().then(() => {
    // Set app user model id for windows
    electronApp.setAppUserModelId('com.browsermanager.app')

    // Bản đóng gói không có menu mặc định của Electron (S19).
    if (app.isPackaged) Menu.setApplicationMenu(null)

    // Default open or close DevTools by F12 in development
    // and ignore CommandOrControl + R in production.
    // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
    app.on('browser-window-created', (_, window) => {
      optimizer.watchWindowShortcuts(window)
    })

    let dbReady = false
    try {
      openDb()
      dbReady = true
    } catch (err) {
      log.error('Không mở được DB:', err)
    }

    // Đăng ký IPC đúng 1 lần (AGENTS 4b.8), không đặt trong createWindow.
    const { detectAndNotify } = registerIpc(() => mainWindow)
    detectBrowsersAndNotify = detectAndNotify

    // Detect trình duyệt sau migrate, song song với hiển thị — không chặn cửa sổ.
    // Xong thì báo renderer, vì renderer có thể đã đọc danh sách cũ từ DB.
    if (dbReady) {
      detectAndNotify().catch((err: unknown) => {
        log.error('[detector] Lỗi khi khởi động:', err)
      })
    }

    // Theo dõi process profile (S15): quét ngay để nhận diện profile mồ côi,
    // poll 3s (giãn 10s khi không profile chạy + cửa sổ không focus).
    if (dbReady) {
      startProcessMonitor({
        isWindowFocused: () => mainWindow?.isFocused() ?? false,
        dev: is.dev
      })
    }

    createWindow(getSettings().theme)

    app.on('activate', function () {
      // On macOS it's common to re-create a window in the app when the
      // dock icon is clicked and there are no other windows open.
      if (BrowserWindow.getAllWindows().length === 0) createWindow(getSettings().theme)
    })
  })

  // Thoát app (S15 dừng monitor; S16 hỏi trước khi còn forwarder — C5).
  // app.quit() sau khi Vẫn thoát gọi lại before-quit: isQuitting chặn hỏi lần 2.
  app.on('before-quit', (event) => {
    if (!isQuitting && countForwarders() > 0) {
      event.preventDefault()
      void confirmQuitWithForwarders()
      return
    }
    stopProcessMonitor()
  })

  // Quit when all windows are closed, except on macOS. There, it's common
  // for applications and their menu bar to stay active until the user quits
  // explicitly with Cmd + Q.
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}
