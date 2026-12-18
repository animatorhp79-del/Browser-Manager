import Database from 'better-sqlite3'
import { existsSync, mkdirSync, renameSync } from 'fs'
import { dirname } from 'path'
import { getDbPath } from '../utils/paths'
import * as log from '../utils/log'
import { migrate } from './migrations'

let db: Database.Database | null = null
const startupWarnings: string[] = []

export function getStartupWarnings(): string[] {
  return [...startupWarnings]
}

function openAt(path: string): Database.Database {
  mkdirSync(dirname(path), { recursive: true })
  const instance = new Database(path)
  try {
    instance.pragma('journal_mode = WAL')
    instance.pragma('foreign_keys = ON')
    // Kiểm tra file hỏng sớm (mở được nhưng truy vấn lỗi).
    instance.prepare('SELECT name FROM sqlite_master LIMIT 1').get()
  } catch (err) {
    // Đóng trước khi ném: Windows không cho đổi tên file đang mở.
    instance.close()
    throw err
  }
  return instance
}

/** Chỉ các mã này mới là file hỏng thật. Lỗi khác (khoá file, quyền...) KHÔNG được đổi tên DB. */
const CORRUPT_CODES = new Set(['SQLITE_CORRUPT', 'SQLITE_NOTADB'])

function isCorruptError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null || !('code' in err)) return false
  const code = (err as { code: unknown }).code
  return typeof code === 'string' && CORRUPT_CODES.has(code)
}

export function openDb(): Database.Database {
  if (db) return db
  const path = getDbPath()
  let instance: Database.Database
  try {
    instance = openAt(path)
  } catch (err) {
    if (!isCorruptError(err)) {
      log.error('DB mở lỗi (không phải file hỏng, giữ nguyên file):', err)
      throw err
    }
    log.error('DB hỏng:', err)
    if (existsSync(path)) {
      const corruptPath = `${path}.corrupt-${Date.now()}`
      renameSync(path, corruptPath)
      for (const suffix of ['-wal', '-shm']) {
        if (existsSync(path + suffix)) renameSync(path + suffix, corruptPath + suffix)
      }
      log.warn(`Đã đổi tên DB hỏng thành ${corruptPath}`)
    }
    startupWarnings.push('DB_CORRUPTED')
    instance = openAt(path)
  }
  // Chỉ gán singleton sau khi migrate thành công; lỗi migrate → đóng kết nối và ném ra.
  let version: number
  try {
    version = migrate(instance)
  } catch (err) {
    instance.close()
    log.error('Migration lỗi:', err)
    throw err
  }
  db = instance
  const browsers = (db.prepare('SELECT COUNT(*) AS c FROM browsers').get() as { c: number }).c
  const profiles = (db.prepare('SELECT COUNT(*) AS c FROM profiles').get() as { c: number }).c
  const proxies = (db.prepare('SELECT COUNT(*) AS c FROM proxies').get() as { c: number }).c
  log.info(`DB ready, user_version=${version}, browsers=${browsers}, profiles=${profiles}, proxies=${proxies}, path=${path}`)
  return db
}

export function getDb(): Database.Database {
  return openDb()
}
