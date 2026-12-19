import { getDb } from '../index'
import type { BrowserId } from '@shared/types'

// Ghi chú + lần mở cuối của profile gốc (S21, migration2). Tên và danh sách
// luôn đọc từ Local State; dòng ở đây KHÔNG bị xoá khi profile tạm không
// thấy trong danh sách.

export interface NativeProfileMeta {
  browserId: BrowserId
  dirName: string
  notes: string
  lastLaunchedAt: string | null
}

interface NativeProfileRow {
  browser_id: string
  dir_name: string
  notes: string
  last_launched_at: string | null
}

function toMeta(row: NativeProfileRow): NativeProfileMeta {
  return {
    browserId: row.browser_id as BrowserId,
    dirName: row.dir_name,
    notes: row.notes,
    lastLaunchedAt: row.last_launched_at
  }
}

export function list(): NativeProfileMeta[] {
  const rows = getDb().prepare('SELECT * FROM native_profiles').all() as NativeProfileRow[]
  return rows.map(toMeta)
}

export function get(browserId: BrowserId, dirName: string): NativeProfileMeta | null {
  const row = getDb()
    .prepare('SELECT * FROM native_profiles WHERE browser_id = ? AND dir_name = ?')
    .get(browserId, dirName) as NativeProfileRow | undefined
  return row ? toMeta(row) : null
}

/** Upsert ghi chú, giữ nguyên last_launched_at đã có. */
export function upsertNotes(browserId: BrowserId, dirName: string, notes: string): void {
  getDb()
    .prepare(
      `INSERT INTO native_profiles (browser_id, dir_name, notes, last_launched_at)
       VALUES (?, ?, ?, NULL)
       ON CONFLICT(browser_id, dir_name) DO UPDATE SET notes = excluded.notes`
    )
    .run(browserId, dirName, notes)
}

/** Upsert lần mở cuối (ISO UTC có Z, AGENTS 4b.1), giữ nguyên ghi chú. */
export function upsertLastLaunched(browserId: BrowserId, dirName: string): void {
  getDb()
    .prepare(
      `INSERT INTO native_profiles (browser_id, dir_name, notes, last_launched_at)
       VALUES (?, ?, '', strftime('%Y-%m-%dT%H:%M:%fZ','now'))
       ON CONFLICT(browser_id, dir_name)
       DO UPDATE SET last_launched_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`
    )
    .run(browserId, dirName)
}
