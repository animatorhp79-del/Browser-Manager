import { app, dialog, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import type { Theme } from '@shared/types'
import { openDb } from './db'
import { attachWindowEvents, registerIpc } from './ipc'
import { startProcessMonitor, stopProcessMonitor } from './services/process-monitor'
import { countForwarders, stopAllForwarders } from './services/proxy-forwarder'
import { getSettings } from './services/settings-service'
import { MAIN_STRINGS } from './strings'
import * as log from './utils/log'

let mainWindow: BrowserWindow | null = null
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
  // Create the browser window.
  mainWindow = new BrowserWindow({
    frame: false,
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    // Nền đúng theme đã lưu để không nháy màu lúc mở (REVIEW D10).
    backgroundColor: theme === 'dark' ? '#0B0D12' : '#F7F8FB',
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Preload đọc --bm-theme để expose initialTheme đồng bộ (REVIEW D10).
      additionalArguments: [`--bm-theme=${theme}`]
    }
  })

  attachWindowEvents(mainWindow)

  mainWindow.on('close', (event) => {
    if (!isQuitting && countForwarders() > 0) {
      event.preventDefault()
      void confirmQuitWithForwarders()
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.browsermanager.app')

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

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
