// Kiểm tra bổ sung S19 (review): nội dung bản đóng gói; cài đè khi app + trình duyệt đang mở;
// gỡ cài khi trình duyệt còn mở. Cài vào thư mục TẠM, dữ liệu TẠM, chỉ tắt trình duyệt do script mở.
// Cần `npm run dist` trước. Chạy: node scripts/dev/s19-review.mjs
// Tự dừng nếu máy đã cài Browser Manager thật (bộ cài sẽ gỡ mất bản đó).
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const asar = require('@electron/asar')
const ROOT = resolve(import.meta.dirname, '../..')
const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const REL = join(ROOT, 'release', version)
const SETUP = join(REL, `browser-profile-manager-${version}-setup.exe`)
let failures = 0
function check(name, pass, detail) {
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name} — ${JSON.stringify(detail)}`)
  if (!pass) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const ps = (script) =>
  execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; ${script}`],
    { encoding: 'utf8', windowsHide: true }
  ).trim()
const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
async function until(fn, ms) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await fn()) return true
    await sleep(250)
  }
  return false
}
/** NSIS đòi /D= đứng cuối và không có dấu nháy. */
const runExe = (exe, args, ms = 90000) =>
  new Promise((r) => {
    const p = spawn(exe, args, { windowsVerbatimArguments: true, stdio: 'ignore' })
    const t = setTimeout(() => r('QUÁ GIỜ'), ms)
    p.once('exit', (code) => (clearTimeout(t), r(code)))
  })

const installed = ps(
  `@(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like 'Browser Manager*' }).Count`
)
if (installed !== '0') {
  console.log('DỪNG: máy đang cài Browser Manager thật, chạy tiếp sẽ gỡ mất bản đó.')
  process.exit(2)
}

// ===== Nội dung bản đóng gói =====
const resources = join(REL, 'win-unpacked', 'resources')
const files = asar.listPackage(join(resources, 'app.asar')).map((f) => f.replaceAll('\\', '/'))
const junk = files.filter((f) =>
  /better-sqlite3\/(src|build|deps|binding)|\.(cpp|hpp|vcxproj|tlog|map|ts)$|\/(motion-dom|motion-utils|react)\//.test(f)
)
check('không kèm mã C++ / rác build / thư viện giao diện đã gộp', junk.length === 0, { tổng: files.length, thừa: junk.length, vd: junk[0] })
check('bản đóng gói đúng code đang build', asar.extractFile(join(resources, 'app.asar'), join('out', 'main', 'index.js')).equals(readFileSync(join(ROOT, 'out', 'main', 'index.js'))), null)

// ===== Cài, mở như từ shortcut, cài đè, gỡ =====
const TMP = mkdtempSync(join(tmpdir(), 'bm s19r '))
const APP = join(TMP, 'app')
const DATA = join(TMP, 'dữ liệu')
mkdirSync(DATA)
const exe = join(APP, 'Browser Manager.exe')
let port = 9820
const browserPids = []
async function openApp() {
  port++ // trình duyệt do app mở thừa kế socket cổng debug → mỗi lần một cổng
  const proc = spawn(exe, [`--remote-debugging-port=${port}`, `--user-data-dir=${DATA}`], { cwd: APP, stdio: 'ignore' })
  let page
  await until(async () => {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1000) })).json()
      page = list.find((t) => t.type === 'page')
    } catch {}
    return page
  }, 20000)
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))
  let seq = 0
  const pending = new Map()
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data)
    pending.get(d.id)?.(d.result?.result?.value)
  }
  const js = (expression) =>
    new Promise((r) => {
      pending.set(++seq, r)
      ws.send(JSON.stringify({ id: seq, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
    })
  await until(() => js("typeof window.api === 'object'"), 5000)
  return { proc, js, ws }
}

try {
  check('cài lần đầu', (await runExe(SETUP, ['/S', `/D=${APP}`])) === 0 && existsSync(exe), null)
  const link = ps(
    `$l=Join-Path ([Environment]::GetFolderPath('Desktop')) 'Browser Manager.lnk'; $s=(New-Object -ComObject WScript.Shell).CreateShortcut($l); $s.TargetPath + '|' + $s.WorkingDirectory`
  )
  console.log(`INFO shortcut: ${link}`)

  const app = await openApp()
  await sleep(2500)
  const ids = (await app.js('window.api.browsers.list()')).filter((b) => b.installed).map((b) => b.id)
  for (const id of ids) {
    const r = await app.js(`(async () => { const p = await window.api.profiles.create({ name: 'P ${id}', browserId: '${id}' }); return window.api.profiles.launch({ profileId: p.id, incognito: false, blockLocation: false }) })()`)
    browserPids.push({ id, pid: r.pid })
  }
  await sleep(3000)
  check('mở được mọi trình duyệt đã cài', ids.length > 0 && browserPids.every((b) => alive(b.pid)), browserPids)

  const over = await runExe(SETUP, ['/S', `/D=${APP}`])
  check('cài đè khi app + trình duyệt đang mở', over === 0 && existsSync(exe), { exit: over })
  check('app cũ đã được đóng để cài đè', await until(() => !alive(app.proc.pid), 5000), null)
  check('trình duyệt đang mở không bị tắt theo', browserPids.every((b) => alive(b.pid)), browserPids.filter((b) => !alive(b.pid)))
  try { app.ws.close() } catch {}

  if (existsSync(exe)) {
    const again = await openApp()
    let st
    const seen = await until(async () => {
      st = await again.js('window.api.profiles.statuses()')
      return Object.values(st ?? {}).filter((s) => s.running).length === ids.length
    }, 12000)
    const count = (await again.js('window.api.profiles.list()')).length
    check('mở lại sau cài đè: đủ profile và nhận ra trình duyệt đang mở', seen && count === ids.length, { count, st })
    await again.js('setTimeout(() => window.api.window.close(), 300)')
    again.ws.close()
    if (!(await until(() => !alive(again.proc.pid), 8000))) again.proc.kill()
    await sleep(500)
  }

  const un = join(APP, 'Uninstall Browser Manager.exe')
  await runExe(un, ['/S'])
  const gone = await until(() => !existsSync(APP), 15000)
  check('gỡ cài khi trình duyệt còn mở: thư mục cài sạch', gone, gone ? null : readdirSync(APP).slice(0, 8))
  check('gỡ cài giữ dữ liệu', existsSync(join(DATA, 'browser-manager.db')), null)
} catch (err) {
  check('script không lỗi', false, String(err.stack))
} finally {
  for (const { pid } of browserPids) {
    try {
      execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
    } catch {}
  }
  await sleep(1500)
  rmSync(TMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 })
}
console.log(failures === 0 ? 'S19-REVIEW: ALL PASS' : `S19-REVIEW: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
