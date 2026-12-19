import { app } from 'electron'
import { join } from 'path'
import type { BrowserId } from '@shared/types'

export function getUserDataDir(): string {
  return app.getPath('userData')
}

export function getDbPath(): string {
  return join(getUserDataDir(), 'browser-manager.db')
}

export function getProfilesBaseDir(): string {
  return join(getUserDataDir(), 'profiles')
}

export function getProfileDir(browserId: BrowserId, id: string): string {
  return join(getProfilesBaseDir(), browserId, id)
}

/** Thư mục User Data mặc định của từng trình duyệt, tính từ LOCALAPPDATA (S21). */
export function getNativeRootDirs(): Partial<Record<BrowserId, string>> {
  const local = process.env.LOCALAPPDATA
  if (!local) return {}
  return {
    chrome: join(local, 'Google', 'Chrome', 'User Data'),
    edge: join(local, 'Microsoft', 'Edge', 'User Data'),
    coccoc: join(local, 'CocCoc', 'Browser', 'User Data')
  }
}

export function getLogPath(): string {
  return join(getUserDataDir(), 'logs', 'app.log')
}
