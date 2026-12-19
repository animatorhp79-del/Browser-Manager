// Kiểm tra bổ sung S16 (review) với Chrome thật: cảnh báo "Mất proxy" theo đúng proxy browser đang
// dùng (không theo DB), log khi proxy từ chối mật khẩu. Dữ liệu TẠM, chỉ tắt Chrome do script mở.
// Cần `npm.cmd run build` trước. Chạy: node scripts/dev/s16-review.mjs
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const ROOT = resolve(import.meta.dirname, '../..')
const DIR = mkdtempSync(join(tmpdir(), 'bm s16r '))
// Chrome do app mở thừa kế socket cổng debug → mỗi lần mở app dùng cổng mới.
let cdp = 9420
let failures = 0
function check(name, pass, detail) {
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${pass ? '' : ` — ${JSON.stringify(detail)}`}`)
  if (!pass) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function startApp() {
  const port = ++cdp
  const child = spawn(
    require('electron'),
    [ROOT, `--remote-debugging-port=${port}`, `--user-data-dir=${DIR}`],
    { stdio: 'ignore' }
  )
  let page
  for (let i = 0; i < 300 && !page; i++) {
    await sleep(50)
    page = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2000) })
      .then((r) => r.json())
      .then((l) => l.find((t) => t.type === 'page'))
      .catch(() => undefined)
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((ok, no) => ((ws.onopen = ok), (ws.onerror = no)))
  const pending = new Map()
  let seq = 0
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data)
    pending.get(d.id)?.(d.result?.result?.value)
    pending.delete(d.id)
  }
  const ev = (expression) =>
    new Promise((ok) => {
      pending.set(++seq, ok)
      const params = { expression, awaitPromise: true, returnByValue: true }
      ws.send(JSON.stringify({ id: seq, method: 'Runtime.evaluate', params }))
    })
  const call = (ns, method, ...args) =>
    ev(`window.api.${ns}.${method}(...${JSON.stringify(args)}).then(
      (data) => ({ ok: true, data }), (e) => ({ ok: false, code: e.code, params: e.params }))`)
  for (let i = 0; i < 200; i++) {
    const chrome = (await ev(`window.api?.browsers.list()`))?.find?.((b) => b.id === 'chrome')
    if (chrome?.lastCheckedAt) break
    await sleep(50)
  }
  // Tắt kiểu app bị kill: không qua hộp thoại hỏi thoát.
  const stop = async () => {
    const exited = new Promise((r) => child.once('exit', r))
    child.kill()
    await exited
    ws.close()
    await sleep(400)
  }
  return { ev, call, stop }
}

// Proxy luôn từ chối mật khẩu.
const deny = http.createServer((_q, r) =>
  r.writeHead(407, { 'proxy-authenticate': 'Basic realm="x"' }).end()
)
deny.on('connect', (_q, socket) => {
  socket.on('error', () => {})
  socket.end(
    'HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Basic realm="x"\r\n\r\n'
  )
})
await new Promise((ok) => deny.listen(0, '127.0.0.1', ok))
const PASSWORD = 'mat-khau-bi-mat-16'

const pids = []
let app
try {
  app = await startApp()
  const mkProxy = async (name, extra) =>
    (
      await app.call('proxies', 'create', {
        name,
        type: 'http',
        host: '127.0.0.1',
        port: deny.address().port,
        ...extra
      })
    ).data
  const auth = await mkProxy('auth', { username: 'u', password: PASSWORD })
  const doomed = await mkProxy('sẽ bị xoá', { username: 'u', password: PASSWORD })
  const local = await mkProxy('proxy trên máy', {})
  const colon = await mkProxy('username có :', { username: 'a:b', password: PASSWORD })
  const profiles = {}
  for (const [key, proxyId] of [
    ['giữ nguyên', auth.id],
    ['auth → không proxy', auth.id],
    ['auth → proxy bị xoá', doomed.id],
    ['không proxy → auth', null],
    ['proxy 127.0.0.1 không mật khẩu → auth', local.id]
  ]) {
    const p = (await app.call('profiles', 'create', { name: key, browserId: 'chrome', proxyId }))
      .data
    profiles[key] = p
    const opts = { profileId: p.id, incognito: false, blockLocation: false }
    const r = await app.call('profiles', 'launch', opts)
    if (r.ok) pids.push(r.data.pid)
    else check(`mở "${key}"`, false, r)
  }
  const bad = (
    await app.call('profiles', 'create', { name: 'x', browserId: 'chrome', proxyId: colon.id })
  ).data
  const badRun = await app.call('profiles', 'launch', {
    profileId: bad.id,
    incognito: false,
    blockLocation: false
  })
  check(
    'username có ":" với HTTP → báo lỗi rõ, không mở',
    badRun.code === 'PROXY_FORWARDER_FAILED',
    badRun
  )

  await sleep(4000)
  const st = (await app.call('profiles', 'statuses')).data
  check(
    'app đang chạy bình thường: không profile nào bị coi là mất proxy',
    Object.values(st).length === 5 && Object.values(st).every((s) => !s.proxyLost),
    st
  )
  const log = readFileSync(join(DIR, 'logs', 'app.log'), 'utf8')
  const denied = log.split('\n').filter((l) => l.includes('[warn] [forwarder]'))
  check(
    'proxy từ chối mật khẩu → có dòng log',
    denied.some((l) => l.includes('407') || /credentials/.test(l)),
    denied
  )
  check('log không lặp theo từng request (≤ 3 dòng mỗi profile)', denied.length <= 9, denied.length)
  check('log không có mật khẩu', !log.includes(PASSWORD))

  await app.call('profiles', 'update', profiles['auth → không proxy'].id, { proxyId: null })
  await app.call('proxies', 'delete', doomed.id)
  await app.call('profiles', 'update', profiles['không proxy → auth'].id, { proxyId: auth.id })
  await app.call('profiles', 'update', profiles['proxy 127.0.0.1 không mật khẩu → auth'].id, {
    proxyId: auth.id
  })

  await app.stop()
  app = await startApp()
  const toasts = new Set()
  for (let i = 0; i < 25; i++) {
    const text = (await app.ev('document.body.innerText')) ?? ''
    for (const key of Object.keys(profiles))
      if (text.includes(`Profile "${key}" mất kết nối`)) toasts.add(key)
    await sleep(100)
  }
  const after = (await app.call('profiles', 'statuses')).data
  const badges = await app.ev(
    `[...document.querySelectorAll('[data-profile-id]')].filter((c) => c.textContent.includes('Mất proxy')).map((c) => c.dataset.profileId)`
  )
  for (const [key, p] of Object.entries(profiles)) {
    const want = key === 'giữ nguyên' || key.startsWith('auth →')
    const got = [after[p.id]?.proxyLost === true, badges.includes(p.id), toasts.has(key)]
    check(
      `mở lại app, "${key}" → ${want ? 'CÓ' : 'KHÔNG'} báo mất proxy (trạng thái, thẻ, toast)`,
      after[p.id]?.running === true && got.every((g) => g === want),
      got
    )
  }
} finally {
  for (const pid of pids) {
    try {
      execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true
      })
    } catch {
      // Chrome đã tắt.
    }
  }
  await app?.stop()
  deny.close()
  await sleep(800)
  rmSync(DIR, { recursive: true, force: true, maxRetries: 8, retryDelay: 500 })
}
console.log(failures === 0 ? 'S16-REVIEW: ALL PASS' : `S16-REVIEW: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
