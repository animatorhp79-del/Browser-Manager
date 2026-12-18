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
  instance.pragma('journal_mode = WAL')
  instance.pragma('foreign_keys = ON')
  // Kiểm tra file hỏng sớm (mở được nhưng truy vấn lỗi).
  instance.prepare("SELECT name FROM sqlite_master LIMIT 1").get()
  return instance
}

export function openDb(): Database.Database {
  if (db) return db
  const path = getDbPath()
  try {
    db = openAt(path)
  } catch (err) {
    log.error('DB mở lỗi, coi như file hỏng:', err)
    if (existsSync(path)) {
      const corruptPath = `${path}.corrupt-${Date.now()}`
      renameSync(path, corruptPath)
      for (const suffix of ['-wal', '-shm']) {
        if (existsSync(path + suffix)) renameSync(path + suffix, corruptPath + suffix)
      }
      log.warn(`Đã đổi tên DB hỏng thành ${corruptPath}`)
    }
    startupWarnings.push('DB_CORRUPTED')
    db = openAt(path)
  }
  const version = migrate(db)
  const browsers = (db.prepare('SELECT COUNT(*) AS c FROM browsers').get() as { c: number }).c
  const profiles = (db.prepare('SELECT COUNT(*) AS c FROM profiles').get() as { c: number }).c
  const proxies = (db.prepare('SELECT COUNT(*) AS c FROM proxies').get() as { c: number }).c
  log.info(`DB ready, user_version=${version}, browsers=${browsers}, profiles=${profiles}, proxies=${proxies}, path=${path}`)
  return db
}

export function getDb(): Database.Database {
  return openDb()
}
