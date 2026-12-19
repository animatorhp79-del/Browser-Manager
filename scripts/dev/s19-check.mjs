// Kiểm tra bản ĐÓNG GÓI (exe đã cài) qua CDP với --user-data-dir tạm.
// node scripts/dev/s19-check.mjs <exePath> <dataDir> [shotPath]
import { spawn, execFile } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Server } from 'proxy-chain'

const EXE = process.argv[2]
const DATA_DIR = process.argv[3]
const SHOT = process.argv[4] ?? null
if (!EXE || !DATA_DIR) throw new Error('Thiếu exePath/dataDir')
const CDP_PORT = 9393
const PASSWORD = 's19-pass@:/#%'
let failures = 0
const check = (name, cond, detail = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!cond) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function waitFor(name, fn, timeout = 30000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    try { if (await fn()) return true } catch {}
    await sleep(250)
  }
  check(`chờ: ${name}`, false)
  return false
}

// Upstream proxy HTTP có auth dựng local (như S16) để test forwarder bản đóng gói.
let upstreamHits = 0
const upstream = new Server({
  port: 0, host: '127.0.0.1', verbose: false,
  prepareRequestFunction: ({ username, password }) => {
    if (username !== 's19user' || password !== PASSWORD) {
      const err = new Error('auth fail'); err.statusCode = 407; throw err
    }
    upstreamHits++
    return {}
  }
})
await upstream.listen()
const upstreamPort = upstream.port
console.log(`upstream auth local: 127.0.0.1:${upstreamPort}`)

const appProc = spawn(EXE, [`--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${DATA_DIR}`],
  { stdio: 'ignore', windowsHide: false })
let ws, send, evaluate
try {
  let page = null
  for (let i = 0; i < 80 && !page; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`,
        { signal: AbortSignal.timeout(2000) })).json()
      page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
    } catch {}
    if (!page) await sleep(500)
  }
  if (!page) throw new Error('Không thấy renderer qua CDP (app đóng gói không mở?)')
  ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
  let seq = 0
  const pending = new Map()
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id) }
  }
  send = (method, params = {}) => new Promise((res) => {
    const id = ++seq; pending.set(id, res)
    ws.send(JSON.stringify({ id, method, params }))
  })
  evaluate = async (expr) => {
    const msg = await send('Runtime.evaluate',
      { expression: expr, awaitPromise: true, returnByValue: true })
    if (msg.result?.exceptionDetails) {
      throw new Error(JSON.stringify(msg.result.exceptionDetails).slice(0, 500))
    }
    return msg.result?.result?.value
  }
  await send('Runtime.enable'); await send('Page.enable')
  await waitFor('window.api sẵn sàng', () => evaluate(`typeof window.api === 'object'`))

  const info = await evaluate(`window.api.app.getAppInfo()`)
  check('bản đóng gói isDev=false', info?.isDev === false, JSON.stringify(info))
  const { version } = JSON.parse(readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8'))
  check(`version ${version}`, info?.version === version)
  const browsers = await evaluate(`window.api.browsers.list()`)
  const chrome = browsers.find((b) => b.id === 'chrome')
  check('Chrome được phát hiện đã cài', chrome?.installed === true, chrome?.exePath ?? '')

  const proxy = await evaluate(`window.api.proxies.create(${JSON.stringify({
    name: 'S19 auth', type: 'http', host: '127.0.0.1', port: upstreamPort,
    username: 's19user', password: PASSWORD })})`)
  check('tạo proxy auth, hasPassword, không lộ password',
    proxy?.hasPassword === true && !('password' in proxy) && !('passwordEnc' in proxy))
  const test = await evaluate(`window.api.proxies.test(${JSON.stringify(proxy.id)})`)
  check('test proxy auth qua upstream local ok + có IP', test?.ok === true && !!test.ip,
    JSON.stringify(test))

  const profile = await evaluate(`window.api.profiles.create(${JSON.stringify({
    name: 'S19 đóng gói', browserId: 'chrome', proxyId: proxy.id,
    blockLocationDefault: true })})`)
  check('tạo profile, thư mục trong dataDir tạm',
    !!profile?.id && profile.userDataDir.startsWith(DATA_DIR), profile?.userDataDir ?? '')
  const launched = await evaluate(`window.api.profiles.launch(${JSON.stringify({
    profileId: profile.id, incognito: false, blockLocation: true })})`)
  check('mở Chrome từ bản đóng gói có PID', Number.isInteger(launched?.pid), `pid=${launched?.pid}`)
  await waitFor('status running', async () => {
    const st = await evaluate(`window.api.profiles.statuses()`)
    return st[profile.id]?.running === true
  })
  check('DB tạo trong dataDir tạm', existsSync(join(DATA_DIR, 'browser-manager.db')))

  // Command line Chrome: proxy-server trỏ forwarder 127.0.0.1, không chứa mật khẩu.
  const cmdline = await new Promise((resolvePromise) => {
    const script = `[Console]::OutputEncoding=[Text.Encoding]::UTF8; ` +
      `(Get-CimInstance Win32_Process -Filter "ProcessId=${launched.pid}").CommandLine`
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, timeout: 15000 },
      (err, stdout) => resolvePromise(err ? '' : stdout.trim()))
  })
  check('Chrome dùng forwarder 127.0.0.1', /--proxy-server=http:\/\/127\.0\.0\.1:\d+/.test(cmdline),
    cmdline.slice(0, 220))
  check('command line không chứa mật khẩu proxy', !cmdline.includes(PASSWORD) &&
    !cmdline.includes(encodeURIComponent(PASSWORD)))
  check('user-data-dir đúng profile (đường dẫn có dấu cách + dấu)',
    cmdline.toLowerCase().includes(profile.id.toLowerCase()))

  // F12 không mở DevTools, Ctrl+R không reload ở bản đóng gói.
  await evaluate(`window.__s19marker = 42; true`)
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'F12', code: 'F12', windowsVirtualKeyCode: 123 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'F12', code: 'F12', windowsVirtualKeyCode: 123 })
  await sleep(1200)
  const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()
  check('F12 không mở DevTools', !targets.some((t) => (t.url ?? '').startsWith('devtools://')),
    targets.map((t) => t.type).join(','))
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'r', code: 'KeyR', modifiers: 2, windowsVirtualKeyCode: 82 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'r', code: 'KeyR', modifiers: 2, windowsVirtualKeyCode: 82 })
  await sleep(1200)
  check('Ctrl+R không reload trang', (await evaluate(`window.__s19marker`)) === 42)

  if (SHOT) {
    const shot = await send('Page.captureScreenshot', { format: 'png' })
    if (shot.result?.data) writeFileSync(SHOT, Buffer.from(shot.result.data, 'base64'))
  }

  await evaluate(`window.api.profiles.close(${JSON.stringify(profile.id)})`)
  await waitFor('profile đã đóng', async () => {
    const st = await evaluate(`window.api.profiles.statuses()`)
    return st[profile.id]?.running !== true
  }, 20000)
  check('traffic thật đã đi qua upstream auth', upstreamHits > 0, `hits=${upstreamHits}`)
} catch (err) {
  check('script không lỗi bất ngờ', false, String(err).slice(0, 400))
} finally {
  try {
    await Promise.race([evaluate(`window.api.window.close()`), sleep(5000)])
  } catch {}
  await sleep(2500)
  if (appProc.exitCode === null) appProc.kill()
  try { ws?.close() } catch {}
  await Promise.race([upstream.close(true).catch(() => {}), sleep(5000)])
}
console.log(failures === 0 ? 'S19-CHECK: ALL PASS' : `S19-CHECK: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
