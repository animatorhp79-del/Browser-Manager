// Kiểm tra bổ sung S11 (review) — KHÔNG cần hook trong main, tự mở/tắt app build với
// thư mục dữ liệu TẠM. Cần `npm.cmd run build` trước. Chạy: node scripts/dev/s11-review.mjs
// Giải mã bằng chính safeStorage của app qua inspector, chỉ trả boolean (không in mật khẩu).
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const Database = require('better-sqlite3')
const ROOT = resolve(import.meta.dirname, '../..')
const DIR = mkdtempSync(join(tmpdir(), 'bm-s11r-'))
const DB = join(DIR, 'browser-manager.db')
const PW = 'mật' + 'Khẩu@:/#% '
const CDP = 9349
const INSPECT = 9232

let failures = 0
function check(name, pass, detail) {
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${pass ? '' : ` — ${JSON.stringify(detail)}`}`)
  if (!pass) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function connect(port, predicate) {
  for (let i = 0; i < 60; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
      const target = targets.find(predicate)
      if (target) {
        const ws = new WebSocket(target.webSocketDebuggerUrl)
        await new Promise((ok, no) => ((ws.onopen = ok), (ws.onerror = no)))
        let seq = 0
        return {
          close: () => ws.close(),
          ev: (expression, extra = {}) =>
            new Promise((ok, no) => {
              const id = ++seq
              ws.addEventListener('message', function on(msg) {
                const data = JSON.parse(msg.data)
                if (data.id !== id) return
                ws.removeEventListener('message', on)
                const err = data.result?.exceptionDetails ?? data.error
                if (err) no(new Error(JSON.stringify(err).slice(0, 500)))
                else ok(data.result.result.value)
              })
              ws.send(
                JSON.stringify({
                  id,
                  method: 'Runtime.evaluate',
                  params: { expression, awaitPromise: true, returnByValue: true, ...extra }
                })
              )
            })
        }
      }
    } catch {
      // app chưa mở cổng, thử lại
    }
    await sleep(250)
  }
  throw new Error(`Không kết nối được cổng ${port}`)
}

async function startApp() {
  const child = spawn(
    require('electron'),
    [ROOT, `--remote-debugging-port=${CDP}`, `--inspect=${INSPECT}`, `--user-data-dir=${DIR}`],
    { stdio: 'ignore' }
  )
  const page = await connect(CDP, (t) => t.type === 'page')
  const main = await connect(INSPECT, () => true)
  for (let i = 0; i < 100; i++) {
    if (await page.ev(`document.readyState === 'complete' && !!window.api?.proxies`)) break
    await sleep(100)
  }
  const call = (method, ...args) =>
    page.ev(`window.api.proxies.${method}(...${JSON.stringify(args)}).then(
      (data) => ({ ok: true, data }), (e) => ({ ok: false, code: e.code, params: e.params }))`)
  const kill = async () => {
    page.close()
    main.close()
    const exited = new Promise((r) => child.once('exit', r))
    child.kill('SIGKILL')
    await exited
    await sleep(500)
  }
  return { call, main, kill }
}

function withDb(fn) {
  const db = new Database(DB)
  try {
    return fn(db)
  } finally {
    db.close()
  }
}
const encOf = (id) =>
  withDb((db) => db.prepare('SELECT password_enc AS e FROM proxies WHERE id = ?').get(id).e)

/** 'match' | 'differ' | 'error' — không trả mật khẩu ra ngoài. */
const decryptCheck = (app, enc) =>
  app.main.ev(
    `(() => { try {
       const { safeStorage } = process.mainModule.require('electron')
       return safeStorage.decryptString(Buffer.from(${JSON.stringify(enc)}, 'base64')) === ${JSON.stringify(PW)} ? 'match' : 'differ'
     } catch { return 'error' } })()`,
    { includeCommandLineAPI: true }
  )

let app
try {
  const base = { name: 'P', type: 'http', host: '1.2.3.4', port: 8080 }
  app = await startApp()

  // --- Mật khẩu còn giải mã được sau khi app bị tắt đột ngột (khoá đã ghi xuống Local State) ---
  const saved = await app.call('create', { ...base, username: 'u', password: PW })
  check('create có mật khẩu', saved.ok && saved.data.hasPassword, saved)
  const enc = encOf(saved.data.id)
  check('giải mã đúng trong cùng phiên', (await decryptCheck(app, enc)) === 'match')
  // Lần chạy đầu Chromium ghi khoá sau ~10s; kill sớm hơn là mất khoá (xem utils/crypto.ts).
  let keySaved = false
  for (let i = 0; i < 80 && !keySaved; i++) {
    await sleep(250)
    try {
      keySaved = !!JSON.parse(readFileSync(join(DIR, 'Local State'), 'utf8')).os_crypt?.encrypted_key
    } catch {
      // chưa có file hoặc đang ghi dở
    }
  }
  check('khoá mã hoá được ghi xuống Local State', keySaved)
  await app.kill()
  app = await startApp()
  const again = await app.call('list')
  check('mở lại app: proxy còn, hasPassword=true', again.data?.[0]?.hasPassword === true, again)
  const state = await decryptCheck(app, enc)
  check('mở lại app sau khi bị kill: mật khẩu vẫn giải mã đúng', state === 'match', state)

  // --- Host: chỉ nhận tên miền / IPv4 / [IPv6] ---
  for (const host of ['proxy.example.com', 'my-proxy_1', 'tên-miền.vn', '[2001:db8::1]', '10.0.0.1.']) {
    const r = await app.call('create', { ...base, host })
    check(`host hợp lệ: ${host}`, r.ok && r.data.host === host, r)
    if (r.ok) await app.call('delete', r.data.id)
  }
  const badHosts = [
    '1.2.3.4:8080',
    '1.2.3.4:8080:user:pass',
    'http://1.2.3.4',
    'user:pass@1.2.3.4',
    '1.2.3.4/path',
    'a;https=evil.com',
    'a,direct://',
    'a b',
    '1.2.3.4\u200b',
    '[abc',
    '   '
  ]
  for (const host of badHosts) {
    const r = await app.call('create', { ...base, host })
    check(
      `host bị từ chối: ${JSON.stringify(host)}`,
      !r.ok && r.code === 'VALIDATION_ERROR' && r.params?.field === 'host',
      r
    )
    if (r.ok) await app.call('delete', r.data.id)
  }

  // --- Sửa không gửi username = giữ nguyên; null/'' = xoá ---
  const id = saved.data.id
  const keep = await app.call('update', id, { ...base, name: 'P2' })
  check('update không gửi username → giữ nguyên', keep.ok && keep.data.username === 'u', keep)
  const clear = await app.call('update', id, { ...base, username: '' })
  check("update username '' → null", clear.ok && clear.data.username === null, clear)

  // --- Dữ liệu IPC sai kiểu → VALIDATION_ERROR, không rơi vào UNKNOWN ---
  const cases = [
    ['create', [null]],
    ['create', [[]]],
    ['create', [{ ...base, name: 5 }]],
    ['create', [{ ...base, port: '8080' }]],
    ['create', [{ ...base, port: 80.5 }]],
    ['create', [{ ...base, password: 123 }]],
    ['create', [{ ...base, username: {} }]],
    ['update', [id, 'x']],
    ['update', [5, base]],
    ['delete', [null]]
  ]
  for (const [method, args] of cases) {
    const r = await app.call(method, ...args)
    check(`${method}(${JSON.stringify(args)}) → VALIDATION_ERROR`, r.code === 'VALIDATION_ERROR', r)
  }
  const end = await app.call('list')
  check('không sót proxy từ ca lỗi', end.data?.length === 1, end.data?.length)
} finally {
  await app?.kill()
  rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
}
console.log(failures === 0 ? 'S11-REVIEW: ALL PASS' : `S11-REVIEW: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
