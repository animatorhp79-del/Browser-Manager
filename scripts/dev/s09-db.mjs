// Script kiểm tra tạm S09: sửa tay user_data_dir trong DB TẠM (ca biên xoá profile
// có thư mục ngoài profiles). Chỉ dùng với DB của --user-data-dir tạm trong s09-run.ps1.
// Chạy từ thư mục gốc dự án: node scripts/dev/s09-db.mjs <dbPath> <profileId> <userDataDirMoi>
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const Database = require('better-sqlite3')

const [dbPath, profileId, newDir] = process.argv.slice(2)
if (!dbPath || !profileId || !newDir) throw new Error('Thiếu tham số')

const db = new Database(dbPath)
try {
  const info = db.prepare('UPDATE profiles SET user_data_dir = ? WHERE id = ?').run(newDir, profileId)
  console.log(JSON.stringify({ changes: info.changes }))
  if (info.changes !== 1) process.exit(1)
} finally {
  db.close()
}
