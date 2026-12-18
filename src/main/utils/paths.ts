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

export function getLogPath(): string {
  return join(getUserDataDir(), 'logs', 'app.log')
}
