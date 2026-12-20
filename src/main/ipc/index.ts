import { app, ipcMain, shell, type BrowserWindow } from 'electron'
import { mkdir } from 'fs/promises'
import { dirname } from 'path'
import { AppError } from '@shared/errors'
import { EVENTS, IPC, type EventChannel, type EventPayloads } from '@shared/ipc'
import { validateRendererErrorReport } from '@shared/validation'
import type { BrowserInfo } from '@shared/types'
import { getStartupWarnings } from '../db/index'
import * as browsersRepo from '../db/repos/browsers.repo'
import { detectBrowsers } from '../services/browser-detector'
import {
  createProfile,
  deleteProfile,
  getProfile,
  listProfiles,
  updateProfile
} from '../services/profile-service'
import { listGoogleAccounts } from '../services/google-account-service'
import { closeProfile, launchProfile, setLaunchNotifier } from '../services/browser-launcher'
import {
  closeNativeProfile,
  launchNativeProfile,
  listNativeProfiles,
  setNativeStatusNotifier,
  updateNativeNotes
} from '../services/native-profile-service'
import {
  isProxyLost,
  setClosedNotifier,
  setProxyLostNotifier,
  whenInitialScanDone
} from '../services/process-monitor'
import { createProxy, deleteProxy, listProxies, updateProxy } from '../services/proxy-service'
import * as runtimeRegistry from '../services/runtime-registry'
import { testProxy, testProxyDraft } from '../services/proxy-tester'
import { getProfilesDataSize } from '../services/data-size'
import { getSettings, updateSettings } from '../services/settings-service'
import * as log from '../utils/log'
import { getLogPath, getUserDataDir } from '../utils/paths'
import { wrapHandler } from './wrap'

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
  ipcMain.handle(
    IPC.browsers.list,
    wrapHandler(() => browsersRepo.list())
  )

  // Registry trạng thái chạy → event realtime cho renderer (S14; S15 polling mở rộng).
  runtimeRegistry.onRuntimeChanged((change) => {
    sendEvent(EVENTS.profileStatusChanged, {
      profileId: change.profileId,
      running: change.running,
      pid: change.pid,
      proxyLost: change.running && isProxyLost(change.profileId)
    })
  })
  setLaunchNotifier((profileId, pid) => {
    sendEvent(EVENTS.profileLaunched, { profileId, pid })
  })
  setClosedNotifier((profileId) => {
    sendEvent(EVENTS.profileClosed, { profileId })
  })
  setNativeStatusNotifier((running) => {
    sendEvent(EVENTS.nativeStatusChanged, { running })
  })
  // Profile mồ côi mất forwarder proxy xác thực (S16, REVIEW C6).
  setProxyLostNotifier((profileId) => {
    sendEvent(EVENTS.profileProxyLost, { profileId })
  })

  // Profiles — thật (S09 CRUD, S14 launch, S15 close/statuses + monitor).
  ipcMain.handle(
    IPC.profiles.list,
    wrapHandler((filter: unknown) => listProfiles(filter))
  )
  ipcMain.handle(
    IPC.profiles.get,
    wrapHandler((id: unknown) => getProfile(id))
  )
  ipcMain.handle(
    IPC.profiles.create,
    wrapHandler((input: unknown) => createProfile(input))
  )
  ipcMain.handle(
    IPC.profiles.update,
    wrapHandler((id: unknown, patch: unknown) => updateProfile(id, patch))
  )
  ipcMain.handle(
    IPC.profiles.delete,
    wrapHandler((id: unknown) => deleteProfile(id))
  )
  ipcMain.handle(
    IPC.profiles.launch,
    wrapHandler((opts: unknown) => launchProfile(opts))
  )
  ipcMain.handle(
    IPC.profiles.close,
    wrapHandler((id: unknown) => closeProfile(id))
  )
  ipcMain.handle(
    IPC.profiles.statuses,
    wrapHandler(async () => {
      // Chờ lượt quét đầu tiên xong để profile mồ côi hiện đúng (S15).
      await whenInitialScanDone()
      const statuses = runtimeRegistry.statuses()
      // Kèm proxyLost: lượt quét đầu có thể xong trước khi renderer subscribe
      // event profile:proxy-lost, badge/toast dựa vào đây (C6).
      for (const status of Object.values(statuses)) {
        status.proxyLost = isProxyLost(status.profileId)
      }
      return statuses
    })
  )

  // Profile gốc (S21, REVIEW D16): chỉ đọc Local State, không qua bảng
  // profiles / registry / monitor. Mở chỉ sau khi khớp tên trong Local State.
  ipcMain.handle(
    IPC.profiles.listNative,
    wrapHandler(() => listNativeProfiles())
  )
  ipcMain.handle(
    IPC.profiles.launchNative,
    wrapHandler((opts: unknown) => launchNativeProfile(opts))
  )
  ipcMain.handle(
    IPC.profiles.closeNative,
    wrapHandler((ref: unknown) => closeNativeProfile(ref))
  )
  ipcMain.handle(
    IPC.profiles.updateNativeNotes,
    wrapHandler((input: unknown) => updateNativeNotes(input))
  )
  ipcMain.handle(
    IPC.profiles.googleAccounts,
    wrapHandler(() => listGoogleAccounts())
  )

  // Proxies — thật (S11 CRUD, S12 test/testDraft).
  // Chỉ trả Proxy công khai (hasPassword), không bao giờ gửi password/passwordEnc (D7).
  ipcMain.handle(
    IPC.proxies.list,
    wrapHandler(() => listProxies())
  )
  ipcMain.handle(
    IPC.proxies.create,
    wrapHandler((input: unknown) => createProxy(input))
  )
  ipcMain.handle(
    IPC.proxies.update,
    wrapHandler((id: unknown, patch: unknown) => updateProxy(id, patch))
  )
  ipcMain.handle(
    IPC.proxies.delete,
    wrapHandler((id: unknown) => deleteProxy(id))
  )
  ipcMain.handle(
    IPC.proxies.test,
    wrapHandler((id: unknown) => testProxy(id))
  )
  ipcMain.handle(
    IPC.proxies.testDraft,
    wrapHandler((input: unknown) => testProxyDraft(input))
  )

  // App — thật.
  ipcMain.handle(
    IPC.app.getVersion,
    wrapHandler(() => app.getVersion())
  )
  ipcMain.handle(
    IPC.app.openDataFolder,
    wrapHandler(async () => {
      const error = await shell.openPath(getUserDataDir())
      if (error) throw new AppError('UNKNOWN', { err: error })
    })
  )
  ipcMain.handle(
    IPC.app.getSettings,
    wrapHandler(() => getSettings())
  )
  ipcMain.handle(IPC.app.setSettings, wrapHandler(updateSettings))
  ipcMain.handle(
    IPC.app.getStartupWarnings,
    wrapHandler(() => getStartupWarnings())
  )
  // Settings (S17): dung lượng profiles tính async ở main, không treo UI.
  ipcMain.handle(
    IPC.app.getDataSize,
    wrapHandler(() => getProfilesDataSize())
  )
  ipcMain.handle(
    IPC.app.getAppInfo,
    wrapHandler(() => ({
      name: app.getName(),
      version: app.getVersion(),
      dataDir: getUserDataDir(),
      isDev: !app.isPackaged
    }))
  )
  // Lỗi render từ ErrorBoundary (S18): validate chặt ở shared, che thông tin
  // xác thực lỡ nằm trong message/stack (URL proxy user:pass@, password=…)
  // trước khi ghi log — không bao giờ ghi secret (AGENTS 4b.10).
  ipcMain.handle(
    IPC.app.logRendererError,
    wrapHandler((input: unknown) => {
      const report = validateRendererErrorReport(input)
      const redact = (text: string): string =>
        text
          .replace(/(\w[\w+.-]*:\/\/)[^\s/@:]+(?::[^\s/@]*)?@/g, '$1***@')
          // Cả dạng JSON: "password":"…"
          .replace(/\b(password|passwd|pwd|token|secret)("?\s*[:=]\s*)("[^"]*"|\S+)/gi, '$1$2***')
      log.error(
        '[renderer] Lỗi giao diện:',
        redact(report.message),
        report.stack !== undefined ? `\n${redact(report.stack)}` : '',
        report.componentStack !== undefined
          ? `\nComponent stack:${redact(report.componentStack)}`
          : ''
      )
    })
  )
  ipcMain.handle(
    IPC.app.openLogFolder,
    wrapHandler(async () => {
      const logDir = dirname(getLogPath())
      await mkdir(logDir, { recursive: true })
      const error = await shell.openPath(logDir)
      if (error) throw new AppError('UNKNOWN', { err: error })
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
  // DevTools chỉ ở bản dev (SPEC 4.10): bản đóng gói không đăng ký handler này.
  if (!app.isPackaged) {
    ipcMain.handle(
      IPC.window.toggleDevTools,
      wrapHandler(() => {
        liveWindow()?.webContents.toggleDevTools()
      })
    )
  }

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
