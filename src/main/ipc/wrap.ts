import { AppError, type IpcResult } from '@shared/errors'
import * as log from '../utils/log'

/**
 * Bọc handler IPC (REVIEW C10): AppError → { ok:false, error },
 * lỗi khác → UNKNOWN với params.err = message. Luôn log lỗi ở main.
 * Dùng: ipcMain.handle(IPC.profiles.list, wrapHandler((filter) => service.list(filter)))
 */
export function wrapHandler<Args extends unknown[], T>(
  fn: (...args: Args) => Promise<T> | T
): (_event: unknown, ...args: Args) => Promise<IpcResult<T>> {
  return async (_event, ...args) => {
    try {
      const data = await fn(...args)
      return { ok: true, data }
    } catch (err) {
      if (err instanceof AppError) {
        log.error(`[ipc] AppError ${err.code}`, err.params ?? '')
        return { ok: false, error: { code: err.code, params: err.params } }
      }
      const message = err instanceof Error ? err.message : String(err)
      log.error('[ipc] UNKNOWN', err)
      return { ok: false, error: { code: 'UNKNOWN', params: { err: message } } }
    }
  }
}
