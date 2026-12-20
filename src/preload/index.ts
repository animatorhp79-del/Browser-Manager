import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { ErrorCode, ErrorParams, IpcResult } from '@shared/errors'
import { EVENTS, IPC, type Api, type EventChannel, type EventPayloads } from '@shared/ipc'
import type { Theme } from '@shared/types'

/**
 * Lỗi ném sang renderer là OBJECT THƯỜNG (không phải Error):
 * Error qua contextBridge bị mất thuộc tính riêng (code, params).
 */
interface AppErrorLike {
  name: 'AppError'
  code: ErrorCode
  params?: ErrorParams
}

async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  const result = (await ipcRenderer.invoke(channel, ...args)) as IpcResult<T>
  if (result.ok) return result.data
  const error: AppErrorLike = {
    name: 'AppError',
    code: result.error.code,
    params: result.error.params
  }
  throw error
}

const EVENT_CHANNELS = new Set<string>(Object.values(EVENTS))

// Main truyền theme đã lưu qua additionalArguments (REVIEW D10) để renderer
// áp đúng theme trước lần render đầu, không nháy màu.
const themeArg = process.argv.find((arg) => arg.startsWith('--bm-theme='))
const initialTheme: Theme = themeArg === '--bm-theme=light' ? 'light' : 'dark'

const api: Api = {
  initialTheme,
  browsers: {
    detect: () => invoke(IPC.browsers.detect),
    list: () => invoke(IPC.browsers.list)
  },
  profiles: {
    list: (filter) => invoke(IPC.profiles.list, filter),
    get: (id) => invoke(IPC.profiles.get, id),
    create: (input) => invoke(IPC.profiles.create, input),
    update: (id, patch) => invoke(IPC.profiles.update, id, patch),
    delete: (id) => invoke(IPC.profiles.delete, id),
    launch: (opts) => invoke(IPC.profiles.launch, opts),
    close: (id) => invoke(IPC.profiles.close, id),
    statuses: () => invoke(IPC.profiles.statuses),
    listNative: () => invoke(IPC.profiles.listNative),
    launchNative: (opts) => invoke(IPC.profiles.launchNative, opts),
    closeNative: (ref) => invoke(IPC.profiles.closeNative, ref),
    updateNativeNotes: (input) => invoke(IPC.profiles.updateNativeNotes, input),
    googleAccounts: () => invoke(IPC.profiles.googleAccounts)
  },
  proxies: {
    list: () => invoke(IPC.proxies.list),
    create: (input) => invoke(IPC.proxies.create, input),
    update: (id, patch) => invoke(IPC.proxies.update, id, patch),
    delete: (id) => invoke(IPC.proxies.delete, id),
    test: (id) => invoke(IPC.proxies.test, id),
    testDraft: (input) => invoke(IPC.proxies.testDraft, input)
  },
  app: {
    openDataFolder: () => invoke(IPC.app.openDataFolder),
    getVersion: () => invoke(IPC.app.getVersion),
    getSettings: () => invoke(IPC.app.getSettings),
    setSettings: (settings) => invoke(IPC.app.setSettings, settings),
    getStartupWarnings: () => invoke(IPC.app.getStartupWarnings),
    getDataSize: () => invoke(IPC.app.getDataSize),
    getAppInfo: () => invoke(IPC.app.getAppInfo),
    openLogFolder: () => invoke(IPC.app.openLogFolder),
    logRendererError: (report) => invoke(IPC.app.logRendererError, report)
  },
  window: {
    minimize: () => invoke(IPC.window.minimize),
    toggleMaximize: () => invoke(IPC.window.toggleMaximize),
    close: () => invoke(IPC.window.close),
    isMaximized: () => invoke(IPC.window.isMaximized),
    toggleDevTools: () => invoke(IPC.window.toggleDevTools)
  },
  on<C extends EventChannel>(channel: C, handler: (payload: EventPayloads[C]) => void): () => void {
    if (!EVENT_CHANNELS.has(channel)) {
      // Throw đồng bộ trong preload: qua contextBridge chỉ còn message,
      // nên ghi rõ kênh sai vào message thay vì object code/params.
      throw new Error(`Kênh sự kiện không hợp lệ: ${channel}`)
    }
    // Listener bọc ngoài chỉ chuyển payload, KHÔNG chuyển event (lộ sender).
    const listener = (_event: IpcRendererEvent, payload: EventPayloads[C]): void => {
      handler(payload)
    }
    ipcRenderer.on(channel, listener)
    return () => {
      ipcRenderer.removeListener(channel, listener)
    }
  }
}

contextBridge.exposeInMainWorld('api', api)
