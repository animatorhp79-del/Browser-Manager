import { getDb } from '../index'
import type { BrowserId, Profile } from '@shared/types'
import { matchesSearch } from '@shared/search'

interface ProfileRow {
  id: string
  name: string
  browser_id: string
  proxy_id: string | null
  notes: string
  user_data_dir: string
  incognito_default: number
  block_location_default: number
  created_at: string
  updated_at: string
  last_launched_at: string | null
}

function toProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    name: row.name,
    browserId: row.browser_id as BrowserId,
    proxyId: row.proxy_id,
    notes: row.notes,
    userDataDir: row.user_data_dir,
    incognitoDefault: row.incognito_default === 1,
    blockLocationDefault: row.block_location_default === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLaunchedAt: row.last_launched_at
  }
}

export interface ProfileListFilter {
  browserId?: BrowserId
  search?: string
}

export function list(filter: ProfileListFilter = {}): Profile[] {
  const db = getDb()
  const rows = (
    filter.browserId
      ? db.prepare('SELECT * FROM profiles WHERE browser_id = ? ORDER BY created_at DESC').all(filter.browserId)
      : db.prepare('SELECT * FROM profiles ORDER BY created_at DESC').all()
  ) as ProfileRow[]
  const profiles = rows.map(toProfile)
  // Không dùng LIKE: SQLite chỉ bỏ qua hoa/thường với ASCII và coi % _ là ký tự đại diện.
  // Lọc bằng JS để "an do" / "ấn độ" đều khớp "Ấn Độ" (số profile nhỏ, chi phí không đáng kể).
  const search = filter.search
  return search ? profiles.filter((p) => matchesSearch(search, p.name, p.notes)) : profiles
}

export function get(id: string): Profile | null {
  const row = getDb().prepare('SELECT * FROM profiles WHERE id = ?').get(id) as ProfileRow | undefined
  return row ? toProfile(row) : null
}

export function insert(profile: Profile): void {
  getDb()
    .prepare(
      `INSERT INTO profiles (id, name, browser_id, proxy_id, notes, user_data_dir,
         incognito_default, block_location_default, created_at, updated_at, last_launched_at)
       VALUES (@id, @name, @browserId, @proxyId, @notes, @userDataDir,
         @incognitoDefault, @blockLocationDefault, @createdAt, @updatedAt, @lastLaunchedAt)`
    )
    .run({
      ...profile,
      incognitoDefault: profile.incognitoDefault ? 1 : 0,
      blockLocationDefault: profile.blockLocationDefault ? 1 : 0
    })
}

export interface ProfilePatch {
  name?: string
  proxyId?: string | null
  notes?: string
  incognitoDefault?: boolean
  blockLocationDefault?: boolean
}

export function update(id: string, patch: ProfilePatch): void {
  const sets: string[] = []
  const params: Record<string, string | number | null> = { id }
  if (patch.name !== undefined) { sets.push('name = @name'); params.name = patch.name }
  if (patch.proxyId !== undefined) { sets.push('proxy_id = @proxyId'); params.proxyId = patch.proxyId }
  if (patch.notes !== undefined) { sets.push('notes = @notes'); params.notes = patch.notes }
  if (patch.incognitoDefault !== undefined) {
    sets.push('incognito_default = @incognitoDefault')
    params.incognitoDefault = patch.incognitoDefault ? 1 : 0
  }
  if (patch.blockLocationDefault !== undefined) {
    sets.push('block_location_default = @blockLocationDefault')
    params.blockLocationDefault = patch.blockLocationDefault ? 1 : 0
  }
  sets.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')")
  getDb().prepare(`UPDATE profiles SET ${sets.join(', ')} WHERE id = @id`).run(params)
}

export function remove(id: string): void {
  getDb().prepare('DELETE FROM profiles WHERE id = ?').run(id)
}

export function setLastLaunched(id: string): void {
  getDb()
    .prepare("UPDATE profiles SET last_launched_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?")
    .run(id)
}

export function countByBrowser(): Record<string, number> {
  const rows = getDb()
    .prepare('SELECT browser_id, COUNT(*) AS c FROM profiles GROUP BY browser_id')
    .all() as { browser_id: string; c: number }[]
  return Object.fromEntries(rows.map((r) => [r.browser_id, r.c]))
}

export { remove as delete }
