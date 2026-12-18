import { getDb } from '../index'
import type { BrowserId, BrowserInfo } from '@shared/types'

interface BrowserRow {
  id: string
  display_name: string
  exe_path: string | null
  installed: number
  version: string | null
  last_checked_at: string | null
}

function toBrowserInfo(row: BrowserRow): BrowserInfo {
  return {
    id: row.id as BrowserId,
    displayName: row.display_name,
    installed: row.installed === 1,
    exePath: row.exe_path,
    version: row.version,
    lastCheckedAt: row.last_checked_at
  }
}

export function list(): BrowserInfo[] {
  const rows = getDb().prepare('SELECT * FROM browsers ORDER BY id').all() as BrowserRow[]
  return rows.map(toBrowserInfo)
}

export function get(id: BrowserId): BrowserInfo | null {
  const row = getDb().prepare('SELECT * FROM browsers WHERE id = ?').get(id) as BrowserRow | undefined
  return row ? toBrowserInfo(row) : null
}

export function upsertDetection(info: BrowserInfo): void {
  getDb()
    .prepare(
      `INSERT INTO browsers (id, display_name, exe_path, installed, version, last_checked_at)
       VALUES (@id, @displayName, @exePath, @installed, @version, @lastCheckedAt)
       ON CONFLICT(id) DO UPDATE SET display_name=@displayName, exe_path=@exePath,
         installed=@installed, version=@version, last_checked_at=@lastCheckedAt`
    )
    .run({
      id: info.id,
      displayName: info.displayName,
      exePath: info.exePath,
      installed: info.installed ? 1 : 0,
      version: info.version,
      lastCheckedAt: info.lastCheckedAt
    })
}
