import { getDb } from '../index'
import type { Proxy, ProxyTestResult, ProxyType } from '@shared/types'

/** Hàng DB nội bộ main — chứa password_enc, KHÔNG gửi sang renderer (REVIEW D7). */
export interface ProxyRowInternal {
  id: string
  name: string
  type: ProxyType
  host: string
  port: number
  username: string | null
  passwordEnc: string | null
  lastTestAt: string | null
  lastTestIp: string | null
  lastTestCountry: string | null
  lastTestOk: boolean | null
  lastTestLatencyMs: number | null
  createdAt: string
  updatedAt: string
}

interface ProxyDbRow {
  id: string
  name: string
  type: string
  host: string
  port: number
  username: string | null
  password_enc: string | null
  last_test_at: string | null
  last_test_ip: string | null
  last_test_country: string | null
  last_test_ok: number | null
  last_test_latency_ms: number | null
  created_at: string
  updated_at: string
}

function toInternal(row: ProxyDbRow): ProxyRowInternal {
  return {
    id: row.id,
    name: row.name,
    type: row.type as ProxyType,
    host: row.host,
    port: row.port,
    username: row.username,
    passwordEnc: row.password_enc,
    lastTestAt: row.last_test_at,
    lastTestIp: row.last_test_ip,
    lastTestCountry: row.last_test_country,
    lastTestOk: row.last_test_ok === null ? null : row.last_test_ok === 1,
    lastTestLatencyMs: row.last_test_latency_ms,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export function toPublicProxy(row: ProxyRowInternal): Proxy {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    host: row.host,
    port: row.port,
    username: row.username,
    hasPassword: row.passwordEnc !== null && row.passwordEnc !== '',
    lastTest:
      row.lastTestAt === null
        ? null
        : {
            ok: row.lastTestOk === true,
            ip: row.lastTestIp,
            country: row.lastTestCountry,
            latencyMs: row.lastTestLatencyMs,
            at: row.lastTestAt
          },
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  }
}

export function list(): ProxyRowInternal[] {
  const rows = getDb()
    .prepare('SELECT * FROM proxies ORDER BY created_at DESC')
    .all() as ProxyDbRow[]
  return rows.map(toInternal)
}

export function get(id: string): ProxyRowInternal | null {
  const row = getDb().prepare('SELECT * FROM proxies WHERE id = ?').get(id) as
    ProxyDbRow | undefined
  return row ? toInternal(row) : null
}

export function insert(proxy: ProxyRowInternal): void {
  getDb()
    .prepare(
      `INSERT INTO proxies (id, name, type, host, port, username, password_enc,
         last_test_at, last_test_ip, last_test_country, last_test_ok, last_test_latency_ms,
         created_at, updated_at)
       VALUES (@id, @name, @type, @host, @port, @username, @passwordEnc,
         @lastTestAt, @lastTestIp, @lastTestCountry, @lastTestOk, @lastTestLatencyMs,
         @createdAt, @updatedAt)`
    )
    .run({
      ...proxy,
      lastTestOk: proxy.lastTestOk === null ? null : proxy.lastTestOk ? 1 : 0
    })
}

export interface ProxyPatch {
  name?: string
  type?: ProxyType
  host?: string
  port?: number
  username?: string | null
  passwordEnc?: string | null
}

export function update(id: string, patch: ProxyPatch): void {
  const sets: string[] = []
  const params: Record<string, string | number | null> = { id }
  const fields: [keyof ProxyPatch, string][] = [
    ['name', 'name'],
    ['type', 'type'],
    ['host', 'host'],
    ['port', 'port'],
    ['username', 'username'],
    ['passwordEnc', 'password_enc']
  ]
  for (const [key, column] of fields) {
    if (patch[key] !== undefined) {
      sets.push(`${column} = @${key}`)
      params[key] = patch[key] as string | number | null
    }
  }
  sets.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')")
  getDb()
    .prepare(`UPDATE proxies SET ${sets.join(', ')} WHERE id = @id`)
    .run(params)
}

export function remove(id: string): void {
  getDb().prepare('DELETE FROM proxies WHERE id = ?').run(id)
}

export function setTestResult(id: string, result: ProxyTestResult): void {
  getDb()
    .prepare(
      `UPDATE proxies SET last_test_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), last_test_ip = @ip,
         last_test_country = @country, last_test_ok = @ok, last_test_latency_ms = @latencyMs
       WHERE id = @id`
    )
    .run({
      id,
      ip: result.ip ?? null,
      country: result.country ?? null,
      ok: result.ok ? 1 : 0,
      latencyMs: result.latencyMs ?? null
    })
}

/** Xoá kết quả test cũ khi cấu hình kết nối đổi (S11). */
export function clearTestResult(id: string): void {
  getDb()
    .prepare(
      `UPDATE proxies SET last_test_at = NULL, last_test_ip = NULL,
         last_test_country = NULL, last_test_ok = NULL, last_test_latency_ms = NULL
       WHERE id = ?`
    )
    .run(id)
}

/** Số profile đang dùng proxy này (báo khi xoá proxy, S11). */
export function countProfilesUsingProxy(id: string): number {
  const row = getDb().prepare('SELECT COUNT(*) AS c FROM profiles WHERE proxy_id = ?').get(id) as {
    c: number
  }
  return row.c
}

export { remove as delete }
