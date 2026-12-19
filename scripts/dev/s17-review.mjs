// Kiểm tra bổ sung S17 (review), dữ liệu TẠM, không đụng DB/profile thật.
// Cần `npm.cmd run build` trước. Chạy: node scripts/dev/s17-review.mjs [tên ca…]
// File này vừa là script chạy ngoài, vừa sinh main bọc ngoài app build để theo dõi
// cửa sổ từ lúc tạo và giả lập fs lỗi/treo (không làm được qua CDP).
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const Database = require('better-sqlite3')
const ROOT = resolve(import.meta.dirname, '../..')
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe')
const DIR = mkdtempSync(join(tmpdir(), 'bm s17r Phúc '))
const WRAPPER = join(DIR, 'wrapper.cjs')
const only = process.argv.slice(2)
let failures = 0
function check(name, pass, detail) {
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name} — ${JSON.stringify(detail)}`)
  if (!pass) failures++
}

writeFileSync(
  WRAPPER,
  `const { app, screen } = require('electron')
const fs = require('fs')
const path = require('path')
const mode = process.env.BM_CASE
const out = { events: [] }
const profiles = path.join(process.env.BM_DATA, 'profiles')
const dirent = (name, dir) => ({ name, isDirectory: () => dir, isFile: () => !dir, isSymbolicLink: () => false })
const real = { readdir: fs.promises.readdir, lstat: fs.promises.lstat }
if (mode === 'hang') {
  fs.promises.lstat = (p) => String(p).endsWith('hang.bin') ? new Promise(() => {}) : real.lstat(p)
}
if (mode === 'sizeError') {
  fs.promises.readdir = (p, o) => String(p) === profiles
    ? Promise.reject(Object.assign(new Error('giả lập'), { code: 'EACCES' })) : real.readdir(p, o)
}
if (mode === 'many') {
  const dirs = Array.from({ length: 400 }, (_, i) => dirent('d' + i, true))
  const files = Array.from({ length: 1000 }, (_, i) => dirent('f' + i, false))
  fs.promises.readdir = async (p, o) => String(p) === profiles ? dirs : String(p).startsWith(profiles) ? files : real.readdir(p, o)
  // Nhường vòng lặp như thao tác đĩa thật, không thì đo nhầm độ trễ của chính hàm giả lập.
  fs.promises.lstat = (p) => String(p).startsWith(profiles) ? new Promise((r) => setImmediate(() => r({ isFile: () => true, size: 1 }))) : real.lstat(p)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
app.on('browser-window-created', (_, win) => {
  const note = (name) => () => out.events.push(name)
  for (const e of ['show', 'ready-to-show', 'maximize', 'unmaximize']) win.on(e, note(e))
  win.webContents.once('did-finish-load', () => void run(win).catch((e) => { out.error = String(e.stack) }).finally(() => {
    fs.writeFileSync(process.env.BM_OUT, JSON.stringify(out))
    win.close()
    setTimeout(() => app.exit(0), 1500)
  }))
})
async function run(win) {
  const js = (code) => win.webContents.executeJavaScript(code)
  await sleep(2000)
  out.bounds = win.getBounds(); out.normal = win.getNormalBounds()
  out.maximized = win.isMaximized(); out.visible = win.isVisible()
  out.workArea = screen.getPrimaryDisplay().workArea
  out.scale = screen.getPrimaryDisplay().scaleFactor
  if (mode === 'restore') { win.unmaximize(); await sleep(800); out.restored = win.getBounds() }
  if (mode === 'minimized') { win.minimize(); await sleep(1000) }
  if (['hang', 'sizeError', 'many'].includes(mode)) {
    let last = Date.now(), lag = 0
    const t = setInterval(() => { const n = Date.now(); lag = Math.max(lag, n - last - 10); last = n }, 10)
    const start = Date.now()
    const call = js('window.api.app.getDataSize().then((v) => ({ v }), (e) => ({ code: e.code ?? String(e) }))')
    out.size = await Promise.race([call, sleep(36000).then(() => 'KHÔNG TRẢ VỀ')])
    out.ms = Date.now() - start; clearInterval(t); out.lag = lag
    if (mode === 'sizeError') {
      await js("[...document.querySelectorAll('aside button')].find((b) => b.textContent.trim() === 'Cài đặt').click()")
      await sleep(1000)
      out.text = await js("document.querySelector('[data-settings-section=data]').textContent")
      out.pathSelectable = await js("[...document.querySelectorAll('[data-settings-section=browsers] li p')].every((p) => getComputedStyle(p).userSelect === 'text')")
    }
  }
}
require(process.env.BM_MAIN)
`
)

let seq = 0
async function run(DATA, mode, bounds) {
  const outFile = join(DIR, `${mode}-${++seq}.json`)
  if (bounds !== undefined) {
    const db = new Database(join(DATA, 'browser-manager.db'))
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('window.bounds', ?)").run(
      JSON.stringify(bounds)
    )
    db.close()
  }
  const proc = spawn(ELECTRON, [WRAPPER, `--user-data-dir=${DATA}`], {
    stdio: 'ignore',
    env: {
      ...process.env,
      BM_CASE: mode,
      BM_DATA: DATA,
      BM_OUT: outFile,
      BM_MAIN: join(ROOT, 'out', 'main', 'index.js')
    }
  })
  const timer = setTimeout(() => proc.kill(), 60000)
  await new Promise((r) => proc.once('exit', r))
  clearTimeout(timer)
  return existsSync(outFile) ? JSON.parse(readFileSync(outFile, 'utf8')) : { error: 'không có kết quả' }
}
function savedBounds(DATA) {
  const db = new Database(join(DATA, 'browser-manager.db'), { readonly: true })
  const row = db.prepare("SELECT value FROM settings WHERE key = 'window.bounds'").get()
  db.close()
  return JSON.parse(row.value)
}
const near = (a, b) => ['x', 'y', 'width', 'height'].every((k) => Math.abs(a[k] - b[k]) <= 1)

/** Mỗi nhóm có thư mục dữ liệu riêng (single instance khoá theo thư mục) nên chạy song song được. */
async function group(name, fn) {
  if (only.length > 0 && !only.includes(name)) return
  const data = join(DIR, name)
  const first = await run(data, 'first')
  if (first.error || !first.visible) return check(`${name}: mở lần đầu không lỗi`, false, first)
  const area = first.workArea
  await fn({
    data,
    area,
    normal: { x: area.x + 30, y: area.y + 25, width: 1001, height: 651 },
    start: (mode, bounds) => run(data, mode, bounds)
  })
}

try {
  // Ca treo chỉ ngồi chờ 30s nên chạy cùng mọi ca khác.
  const hang = group('hang', async ({ data, start }) => {
    mkdirSync(join(data, 'profiles', 'chrome'), { recursive: true })
    writeFileSync(join(data, 'profiles', 'chrome', 'hang.bin'), 'x')
    writeFileSync(join(data, 'profiles', 'chrome', 'ok.bin'), 'xxxxx')
    const r = await start('hang')
    check('1 file treo: sau 30s vẫn trả kết quả gần đúng', r.size?.v?.approximate === true && r.size.v.bytes === 5 && r.ms < 33000, r.size)
  })
  await Promise.all([
    group('max', async ({ normal, start }) => {
      for (let i = 1; i <= 4; i++) {
        const r = await start('restore', { ...normal, isMaximized: true })
        check(
          `maximize lần ${i}: chỉ hiện sau khi trang vẽ xong, vẫn maximize, restore đúng cỡ`,
          r.events.includes('ready-to-show') && r.events.indexOf('show') > r.events.indexOf('ready-to-show') && r.maximized && near(r.restored, normal),
          { events: r.events, restored: r.restored }
        )
      }
    }),
    group('drift', async ({ data, normal, start }) => {
      await start('first', { ...normal, isMaximized: false })
      for (let i = 0; i < 3; i++) await start('first')
      const saved = savedBounds(data)
      check('mở/tắt 4 lần: kích thước và vị trí không trôi', near(saved, normal), { normal, saved })
    }),
    group('title', async ({ area, start }) => {
      const size = { width: 1000, height: 700, isMaximized: false }
      const bottom = area.y + area.height
      const high = await start('first', { ...size, x: 100, y: area.y - 600 })
      check('thanh tiêu đề trên mép màn hình: kéo về chỗ bấm được', high.bounds.y >= area.y, high.bounds)
      const low = await start('first', { ...size, x: 100, y: bottom - 10 })
      check('thanh tiêu đề dưới mép màn hình: kéo về chỗ bấm được', low.bounds.y < bottom - 100, low.bounds)
      const edge = { ...size, x: area.x - 7, y: area.y }
      const kept = await start('first', edge)
      check('cửa sổ hơi lệch mép trái: giữ nguyên vị trí', near(kept.bounds, edge), kept.bounds)
    }),
    group('misc', async ({ data, normal, start }) => {
      await start('minimized', { ...normal, isMaximized: true })
      const saved = savedBounds(data)
      check('đóng khi thu nhỏ từ maximize: vẫn nhớ maximize', saved.isMaximized === true && near(saved, normal), saved)
      const huge = await start('first', { x: 0, y: 0, width: 1e300, height: 1e300, isMaximized: false })
      check('kích thước vô lý 1e300: mở bình thường', !huge.error && huge.visible, huge.bounds)
      const r = await start('sizeError')
      check('không đọc được thư mục profiles: báo không tính được, không hiện 0 B', r.text?.includes('Không tính được') && !r.text.includes('0 B'), r.text)
      check('đường dẫn exe bôi đen copy được', r.pathSelectable === true, r.pathSelectable)
    })
  ])
  // Đo độ trễ: chạy sau, khi chỉ còn ca treo đang ngồi chờ.
  await group('many', async ({ start }) => {
    const r = await start('many')
    check('400 thư mục x 1.000 file: đếm đủ, main không đứng quá 300ms', r.size?.v?.bytes === 400000 && r.lag < 300, { size: r.size, ms: r.ms, lag: r.lag })
  })
  await hang
} finally {
  await new Promise((r) => setTimeout(r, 500))
  rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
}
console.log(failures === 0 ? 'S17-REVIEW: ALL PASS' : `S17-REVIEW: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
