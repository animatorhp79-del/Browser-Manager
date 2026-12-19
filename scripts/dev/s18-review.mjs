// Kiểm tra bổ sung S18 (review), dữ liệu TẠM, không mở browser thật.
// Cần `npm.cmd run build` trước. Chạy: node scripts/dev/s18-review.mjs (khoảng 15s)
// Đặt biến BM_SHOT=<file.png> để chụp màn hình lỗi.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../..')
const DIR = mkdtempSync(join(tmpdir(), 'bm s18r Phúc '))
const DATA = join(DIR, 'data')
const OUT = join(DIR, 'out.json')
const WRAPPER = join(DIR, 'wrapper.cjs')
let failures = 0
function check(name, pass, detail) {
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name} — ${JSON.stringify(detail)}`)
  if (!pass) failures++
}

writeFileSync(
  WRAPPER,
  `const { app } = require('electron')
const fs = require('fs')
const out = {}
let exiting = false
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const save = () => fs.writeFileSync(process.env.BM_OUT, JSON.stringify(out))
app.on('browser-window-created', (_, win) => {
  win.webContents.once('did-finish-load', () => void run(win).catch((e) => { out.error = String(e.stack) }).finally(() => {
    save(); exiting = true; setTimeout(() => app.exit(0), 300)
  }))
})
async function run(win) {
  const js = (code) => win.webContents.executeJavaScript(code)
  const key = (keyCode, modifiers = []) => {
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers })
    win.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers })
  }
  await sleep(1500)
  // 1. Mở quản lý proxy khi chưa có proxy nào: số đếm ở sidebar không được nháy skeleton.
  await js(\`window.__pulse = 0
    new MutationObserver(() => { window.__pulse += document.querySelectorAll('aside .animate-pulse').length })
      .observe(document.querySelector('aside'), { childList: true, subtree: true })
    ;[...document.querySelectorAll('aside button')].find((b) => b.textContent.includes('Quản lý proxy')).click()\`)
  await sleep(700)
  out.pulse = await js('window.__pulse')
  win.webContents.focus(); key('Escape'); await sleep(500)

  // 2. Gõ tìm kiếm mà kết quả không đổi: card không được vẽ lại. Mỗi lần vẽ card đọc
  // 2 Set theo id (closing, proxyLost), lưới đọc 1 Set (deleting) cho mỗi card.
  await js(\`(async () => { for (let i = 0; i < 40; i++) await window.api.profiles.create({ name: 'Profile ' + i, browserId: 'chrome' }); location.reload() })()\`)
  await sleep(2000)
  out.cards = await js("document.querySelectorAll('[data-testid=profile-card]').length")
  await js(\`window.__ids = new Set([...document.querySelectorAll('[data-profile-id]')].map((e) => e.dataset.profileId))
    window.__has = Set.prototype.has; window.__n = 0
    Set.prototype.has = function (v) { if (typeof v === 'string' && v.length === 36 && this !== window.__ids && window.__has.call(window.__ids, v)) window.__n++; return window.__has.call(this, v) }
    0\`)
  win.webContents.focus(); key('F', ['control']); await sleep(200)
  out.focused = await js("document.activeElement.dataset.testid")
  win.webContents.sendInputEvent({ type: 'char', keyCode: 'p' })
  await sleep(700)
  out.typed = await js("document.activeElement.value")
  out.reads = await js('Set.prototype.has = window.__has, window.__n')

  // 3. Hộp mở profile: focus sẵn ở "Mở ngay" để Enter là mở, không bật nhầm Ẩn danh.
  await js("[...document.querySelectorAll('[data-testid=profile-card] button')].find((b) => b.textContent.trim() === 'Mở').focus(), 0")
  await js("document.activeElement.click()")
  await sleep(500)
  out.launchFocus = await js('document.activeElement.textContent.trim()')
  key('Escape'); await sleep(500)
  out.restored = await js('document.activeElement.textContent.trim()')

  // 4. Giảm chuyển động: thanh đếm ngược của toast đứng yên thì phải ẩn.
  win.webContents.debugger.attach()
  await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await js("[...document.querySelectorAll('aside button')].find((b) => b.textContent.trim() === 'Cài đặt').click()")
  await sleep(500)
  await js("[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Kiểm tra lại').click()")
  for (let i = 0; i < 40 && !(await js("!!document.querySelector('[data-toast-progress]')")); i++) await sleep(100)
  out.bar = await js("(() => { const e = document.querySelector('[data-toast-progress]'); return e && getComputedStyle(e).display })()")
  key('Escape'); await sleep(400)

  // 5. Lỗi render với stack rất dài + mật khẩu dạng JSON.
  await js(\`const filter = Array.prototype.filter
    Array.prototype.filter = function (...a) {
      if (this[0]?.browserId) { const e = new Error('LOI-REVIEW {"password":"bimat123"}'); e.stack = 'STACK ' + 'x'.repeat(20000); throw e }
      return filter.apply(this, a)
    }; 0\`)
  win.webContents.focus(); key('F', ['control']); await sleep(100)
  win.webContents.sendInputEvent({ type: 'char', keyCode: 'r' })
  await sleep(1000)
  out.screen = await js('document.body.textContent')
  out.buttons = await js("[...document.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent.trim())")
  out.drag = await js("[...document.querySelectorAll('div')].some((d) => getComputedStyle(d).webkitAppRegion === 'drag')")
  if (process.env.BM_SHOT) fs.writeFileSync(process.env.BM_SHOT, (await win.webContents.capturePage()).toPNG())
  out.closed = false
  win.once('closed', () => { out.closed = !exiting; save() })
  save()
  await js("document.querySelector('button[aria-label=\\"Đóng\\"]')?.click(), 0").catch(() => {})
  await sleep(700)
}
require(process.env.BM_MAIN)
`
)

try {
  const proc = spawn(
    join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe'),
    [WRAPPER, `--user-data-dir=${DATA}`],
    {
      stdio: 'ignore',
      env: { ...process.env, BM_OUT: OUT, BM_MAIN: join(ROOT, 'out', 'main', 'index.js') }
    }
  )
  const timer = setTimeout(() => proc.kill(), 50000)
  await new Promise((r) => proc.once('exit', r))
  clearTimeout(timer)
  const r = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { error: 'không có kết quả' }
  const log = readFileSync(join(DATA, 'logs', 'app.log'), 'utf8')
  check('script chạy hết', r.error === undefined, r.error)
  check('mở quản lý proxy khi chưa có proxy: sidebar không nháy skeleton', r.pulse === 0, r.pulse)
  check('Ctrl+F focus ô tìm kiếm, gõ được', r.focused === 'profile-search' && r.typed === 'p', [r.focused, r.typed])
  check('gõ tìm kiếm không đổi kết quả: card không vẽ lại', r.cards === 40 && r.reads > 0 && r.reads <= 40, { cards: r.cards, reads: r.reads })
  check('hộp mở profile focus sẵn "Mở ngay"', r.launchFocus === 'Mở ngay', r.launchFocus)
  check('đóng hộp thì focus về nút Mở trên card', r.restored === 'Mở', r.restored)
  check('giảm chuyển động: ẩn thanh đếm ngược toast', r.bar === 'none', r.bar)
  check('lỗi render: hiện màn hình lỗi', r.screen?.includes('Đã xảy ra lỗi') && r.screen.includes('Tải lại'), r.screen?.slice(0, 120))
  check('màn hình lỗi: kéo, thu nhỏ, đóng được cửa sổ', r.drag && r.buttons.includes('Đóng') && r.buttons.includes('Thu nhỏ') && r.closed, { drag: r.drag, buttons: r.buttons, closed: r.closed })
  check('stack dài vẫn ghi log', log.includes('LOI-REVIEW') && log.includes('STACK xxx'), log.split('\n').filter((l) => l.includes('VALIDATION')).slice(-1))
  check('mật khẩu dạng JSON được che trong log', log.includes('LOI-REVIEW') && !log.includes('bimat123'), null)
} finally {
  await new Promise((r) => setTimeout(r, 300))
  rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
}
console.log(failures === 0 ? 'S18-REVIEW: ALL PASS' : `S18-REVIEW: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
