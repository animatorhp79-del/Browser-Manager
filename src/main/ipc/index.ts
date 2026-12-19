import { app, ipcMain, shell, type BrowserWindow } from 'electron'
import { AppError } from '@shared/errors'
import { EVENTS, IPC, type EventChannel, type EventPayloads } from '@shared/ipc'
import type { AppSettings, BrowserInfo } from '@shared/types'
import { validateSettingsPatch } from '@shared/validation'
import * as browsersRepo from '../db/repos/browsers.repo'
import * as settingsRepo from '../db/repos/settings.repo'
import { detectBrowsers } from '../services/browser-detector'
import { getUserDataDir } from '../utils/paths'
import * as log from '../utils/log'
import { wrapHandler } from './wrap'

const SETTINGS_KEY = 'appSettings'
const DEFAULT_SETTINGS: AppSettings = { theme: 'dark' }

function getSettings(): AppSettings {
  const stored = settingsRepo.get<unknown>(SETTINGS_KEY, {})
  try {
    return { ...DEFAULT_SETTINGS, ...validateSettingsPatch(stored) }
  } catch {
    log.warn('[settings] Giá trị lưu trong DB không hợp lệ, dùng mặc định.')
    return { ...DEFAULT_SETTINGS }
  }
}

function notImplemented(): never {
  throw new AppError('UNKNOWN', { err: 'Chưa triển khai' })
}

/**
 * Đăng ký TẤT CẢ channel IPC đúng 1 lần trong whenReady (AGENTS 4b.8),
 * không đặt trong createWindow. getWindow trả cửa sổ hiện tại (có thể null).
 * Trả về hàm detect-rồi-báo renderer để main dùng cho lượt detect lúc khởi động.
 */
export function registerIpc(getWindow: () => BrowserWindow | null): {
  detectAndNotify: () => Promise<BrowserInfo[]>
} {
  const liveWindow = (): BrowserWindow | null => {
    const win = getWindow()
    return win && !win.isDestroyed() ? win : null
  }

  const sendEvent = <C extends EventChannel>(channel: C, payload: EventPayloads[C]): void => {
    const win = liveWindow()
    if (win && !win.webContents.isDestroyed()) {
      win.webContents.send(channel, payload)
    }
  }

  const detectAndNotify = async (): Promise<BrowserInfo[]> => {
    const list = await detectBrowsers()
    sendEvent(EVENTS.browsersUpdated, list)
    return list
  }

  // Browsers — thật.
  ipcMain.handle(IPC.browsers.detect, wrapHandler(detectAndNotify))
  ipcMain.handle(IPC.browsers.list, wrapHandler(() => browsersRepo.list()))

  // Profiles / Proxies — stub, làm ở S09 / S11.
  ipcMain.handle(IPC.profiles.list, wrapHandler(notImplemented))
  ipcMain.handle(IPC.profiles.get, wrapHandler(notImplemented))
  ipcMain.handle(IPC.profiles.create, wrapHandler(notImplemented))
  ipcMain.handle(IPC.profiles.update, wrapHandler(notImplemented))
  ipcMain.handle(IPC.profiles.delete, wrapHandler(notImplemented))
  ipcMain.handle(IPC.profiles.launch, wrapHandler(notImplemented))
  ipcMain.handle(IPC.profiles.close, wrapHandler(notImplemented))
  ipcMain.handle(IPC.profiles.statuses, wrapHandler(notImplemented))
  ipcMain.handle(IPC.proxies.list, wrapHandler(notImplemented))
  ipcMain.handle(IPC.proxies.create, wrapHandler(notImplemented))
  ipcMain.handle(IPC.proxies.update, wrapHandler(notImplemented))
  ipcMain.handle(IPC.proxies.delete, wrapHandler(notImplemented))
  ipcMain.handle(IPC.proxies.test, wrapHandler(notImplemented))

  // App — thật.
  ipcMain.handle(IPC.app.getVersion, wrapHandler(() => app.getVersion()))
  ipcMain.handle(
    IPC.app.openDataFolder,
    wrapHandler(async () => {
      const error = await shell.openPath(getUserDataDir())
      if (error) throw new AppError('UNKNOWN', { err: error })
    })
  )
  ipcMain.handle(IPC.app.getSettings, wrapHandler(() => getSettings()))
  ipcMain.handle(
    IPC.app.setSettings,
    wrapHandler((input: unknown) => {
      const patch = validateSettingsPatch(input)
      const merged: AppSettings = { ...getSettings(), ...patch }
      settingsRepo.set(SETTINGS_KEY, merged)
      return merged
    })
  )

  // Window — thật; bỏ qua nếu cửa sổ null/destroyed.
  ipcMain.handle(
    IPC.window.minimize,
    wrapHandler(() => {
      liveWindow()?.minimize()
    })
  )
  ipcMain.handle(
    IPC.window.toggleMaximize,
    wrapHandler(() => {
      const win = liveWindow()
      if (!win) return
      if (win.isMaximized()) win.unmaximize()
      else win.maximize()
    })
  )
  ipcMain.handle(
    IPC.window.close,
    wrapHandler(() => {
      liveWindow()?.close()
    })
  )
  ipcMain.handle(
    IPC.window.isMaximized,
    wrapHandler(() => liveWindow()?.isMaximized() ?? false)
  )

  return { detectAndNotify }
}

/**
 * Gắn lắng nghe maximize/unmaximize cho một cửa sổ cụ thể → event
 * window:maximized-changed. Gọi trong createWindow (khác registerIpc).
 */
export function attachWindowEvents(win: BrowserWindow): void {
  const notify = (): void => {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send(EVENTS.windowMaximizedChanged, {
        isMaximized: win.isMaximized()
      } satisfies EventPayloads[typeof EVENTS.windowMaximizedChanged])
    }
  }
  win.on('maximize', notify)
  win.on('unmaximize', notify)
}
