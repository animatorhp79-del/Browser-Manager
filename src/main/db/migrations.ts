import type Database from 'better-sqlite3'

type Migration = (db: Database.Database) => void

const migration1: Migration = (db) => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS browsers (
      id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      exe_path TEXT,
      installed INTEGER NOT NULL DEFAULT 0,
      version TEXT,
      last_checked_at TEXT
    );
    CREATE TABLE IF NOT EXISTS proxies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('http','https','socks4','socks5')),
      host TEXT NOT NULL,
      port INTEGER NOT NULL CHECK (port BETWEEN 1 AND 65535),
      username TEXT,
      password_enc TEXT,
      last_test_at TEXT,
      last_test_ip TEXT,
      last_test_country TEXT,
      last_test_ok INTEGER,
      last_test_latency_ms INTEGER,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      browser_id TEXT NOT NULL,
      proxy_id TEXT,
      notes TEXT NOT NULL DEFAULT '',
      user_data_dir TEXT NOT NULL UNIQUE,
      incognito_default INTEGER NOT NULL DEFAULT 0,
      block_location_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      last_launched_at TEXT,
      FOREIGN KEY (browser_id) REFERENCES browsers(id),
      FOREIGN KEY (proxy_id) REFERENCES proxies(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS idx_profiles_browser ON profiles(browser_id);
    CREATE INDEX IF NOT EXISTS idx_profiles_proxy ON profiles(proxy_id);
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
    INSERT OR IGNORE INTO browsers (id, display_name) VALUES
      ('chrome', 'Google Chrome'),
      ('edge', 'Microsoft Edge'),
      ('coccoc', 'Cốc Cốc');
  `)
}

// S21 (REVIEW D16): ghi chú + lần mở cuối của profile gốc. Tên và danh sách
// luôn đọc từ Local State của trình duyệt, không lưu vào DB; profile gốc
// KHÔNG nằm trong bảng profiles. Dòng ở đây không bị xoá khi profile tạm
// không thấy trong Local State (trình duyệt có thể đang ghi / chưa cài lại).
const migration2: Migration = (db) => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS native_profiles (
      browser_id TEXT NOT NULL,
      dir_name TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      last_launched_at TEXT,
      PRIMARY KEY (browser_id, dir_name)
    );
  `)
}

// REVIEW D2: không FTS5/trigger. Mỗi migration tăng user_version lên index+1.
export const migrations: Migration[] = [migration1, migration2]

export function migrate(db: Database.Database): number {
  let version = db.pragma('user_version', { simple: true }) as number
  while (version < migrations.length) {
    const run = db.transaction(() => {
      migrations[version](db)
      db.pragma(`user_version = ${version + 1}`)
    })
    run()
    version += 1
  }
  return version
}
