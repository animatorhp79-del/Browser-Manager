// Kiểm tra bổ sung S12 (review): proxy GIẢ trên máy tự trả JSON nên không cần internet;
// các ca chạy song song (~15 giây). Tự mở/tắt app build với thư mục dữ liệu TẠM.
// Cần `npm.cmd run build` trước. Chạy: node scripts/dev/s12-review.mjs
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { setMaxListeners } from 'node:events'
import http from 'node:http'
import https from 'node:https'
import { createRequire } from 'node:module'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const ROOT = resolve(import.meta.dirname, '../..')
const DIR = mkdtempSync(join(tmpdir(), 'bm-s12r-'))
const CDP = 9348
const JSON_OK = JSON.stringify({ status: 'success', query: '203.0.113.7', countryCode: 'VN' })
const HTTP_OK = `HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${JSON_OK.length}\r\nConnection: close\r\n\r\n${JSON_OK}`

let failures = 0
function check(name, pass, detail) {
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${pass ? '' : ` — ${JSON.stringify(detail)}`}`)
  if (!pass) failures++
}
setMaxListeners(0)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function listen(server, host = '127.0.0.1') {
  const open = new Set()
  server.on('connection', (s) => {
    open.add(s)
    s.on('close', () => open.delete(s)).on('error', () => {})
  })
  await new Promise((ok) => server.listen(0, host, ok))
  return { port: server.address().port, open }
}
const json = (res) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON_OK)

/** SOCKS5 tối thiểu (mỗi gói tin nhỏ tới trong 1 lần data), ghi lại kiểu địa chỉ đích. */
function socks5(seen, requireAuth = false) {
  return net.createServer((s) => {
    s.on('error', () => {})
    s.once('data', () => {
      s.write(Buffer.from([5, requireAuth ? 0xff : 0]))
      if (requireAuth) return s.end()
      s.once('data', (req) => {
        seen.push(req[3])
        s.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0]))
        s.once('data', () => s.end(HTTP_OK))
      })
    })
  })
}

// --- Proxy giả ---
const seen = []
const httpOk = await listen(http.createServer((_q, r) => json(r)))
const http6 = await listen(http.createServer((_q, r) => json(r)), '::1')
const slow = await listen(http.createServer((_q, r) => setTimeout(() => json(r), 1500)))
const silent = await listen(net.createServer((s) => s.resume()))
const silentSocks = await listen(net.createServer((s) => s.resume()))
const stall = await listen(
  http.createServer((_q, r) => {
    r.writeHead(200, { 'content-length': '50' })
    r.write('{')
  })
)
const dropper = await listen(net.createServer((s) => s.destroy()))
const need407 = http.createServer((_q, r) => r.writeHead(407).end())
need407.on('connect', (_q, s) => s.end('HTTP/1.1 407 Proxy Authentication Required\r\n\r\n'))
const auth407 = await listen(need407)
const socksOk = await listen(socks5(seen))
const socks6 = await listen(socks5(seen), '::1')
const socksAuth = await listen(socks5(seen, true))

// Proxy HTTPS thật (TLS tới proxy) với chứng chỉ tự ký, app tin nhờ NODE_EXTRA_CA_CERTS.
const key = join(DIR, 'k.pem')
const cert = join(DIR, 'c.pem')
const ssl = spawnSync('openssl', [
  ...['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-keyout', key, '-out', cert],
  ...['-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost']
])
const tlsProxy =
  ssl.status === 0
    ? await listen(
        https.createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (_q, r) => json(r)),
        'localhost'
      )
    : null

// --- App ---
const child = spawn(
  require('electron'),
  [ROOT, `--remote-debugging-port=${CDP}`, `--user-data-dir=${DIR}`],
  { stdio: 'ignore', env: { ...process.env, ...(tlsProxy ? { NODE_EXTRA_CA_CERTS: cert } : {}) } }
)
let ws
async function connect() {
  for (let i = 0; i < 80; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${CDP}/json/list`)).json()
      const page = list.find((t) => t.type === 'page')
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl)
        await new Promise((ok, no) => ((ws.onopen = ok), (ws.onerror = no)))
        return
      }
    } catch {
      // app chưa mở cổng
    }
    await sleep(250)
  }
  throw new Error('Không kết nối được app')
}
let seq = 0
const ev = (expression) =>
  new Promise((ok) => {
    const id = ++seq
    ws.addEventListener('message', function on(msg) {
      const data = JSON.parse(msg.data)
      if (data.id !== id) return
      ws.removeEventListener('message', on)
      ok(data.result?.result?.value)
    })
    const params = { expression, awaitPromise: true, returnByValue: true }
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params }))
  })
const call = (method, ...args) =>
  ev(`window.api.proxies.${method}(...${JSON.stringify(args)}).then(
    (data) => ({ ok: true, data }), (e) => ({ ok: false, code: e.code, params: e.params }))`)
const draft = async (type, host, port, extra = {}) => {
  const t = Date.now()
  const r = await call('testDraft', { type, host, port, ...extra })
  return { ...(r.data ?? r), ms: Date.now() - t }
}

try {
  await connect()
  for (let i = 0; i < 100; i++) {
    if (await ev(`document.readyState === 'complete' && !!window.api?.proxies`)) break
    await sleep(100)
  }

  async function race() {
    const base = { name: 'R', type: 'http', host: '127.0.0.1', port: slow.port }
    const make = async () => (await call('create', base)).data.id
    const [edited, renamed, removed] = [await make(), await make(), await make()]
    const tests = Promise.all([edited, renamed, removed].map((id) => call('test', id)))
    await sleep(500)
    await call('update', edited, { ...base, host: '10.1.1.1' })
    await call('update', renamed, { ...base, name: 'R2' })
    await call('delete', removed)
    const results = await tests
    const list = (await call('list')).data
    const last = (id) => list.find((p) => p.id === id)?.lastTest
    check('sửa host khi đang test → không ghi kết quả cũ vào cấu hình mới', last(edited) === null, last(edited))
    check('chỉ đổi tên khi đang test → vẫn lưu kết quả', last(renamed)?.ok === true, last(renamed))
    check('xoá proxy khi đang test → không lỗi', results[2].ok, results[2])
  }

  async function silentSocksCase() {
    const r = await draft('socks5', '127.0.0.1', silentSocks.port)
    check('SOCKS5 im lặng → TIMEOUT ~8s', r.error === 'TIMEOUT' && r.ms < 9000, r)
    await sleep(1500)
    check('SOCKS5 im lặng: không còn socket treo sau khi test xong', silentSocks.open.size === 0, silentSocks.open.size)
  }
  async function silentHttpCase() {
    const r = await draft('http', '127.0.0.1', silent.port)
    check('HTTP im lặng → TIMEOUT ~8s', r.error === 'TIMEOUT' && r.ms < 9000, r)
    await sleep(1000)
    check('HTTP im lặng: không còn socket treo', silent.open.size === 0, silent.open.size)
  }
  const expect = async (name, promise, ok) => {
    const r = await promise
    check(name, ok(r), r)
  }
  const good = (r) => r.ok === true && r.ip === '203.0.113.7' && r.country === 'VN'
  const L = '127.0.0.1'
  await Promise.all([
    race(),
    silentSocksCase(),
    silentHttpCase(),
    expect('HTTP trả header rồi treo → TIMEOUT', draft('http', L, stall.port), (r) => r.error === 'TIMEOUT' && r.ms < 9000),
    expect('HTTP ok', draft('http', L, httpOk.port), good),
    expect('HTTP qua IPv6 [::1]', draft('http', '[::1]', http6.port), good),
    expect('SOCKS5 ok', draft('socks5', L, socksOk.port), good),
    expect('SOCKS5 qua IPv6 [::1]', draft('socks5', '[::1]', socks6.port), good),
    expect('host có dấu (HTTP) → NOT_FOUND, tra bằng punycode', draft('http', 'tên-miền.invalid', 80), (r) => r.error === 'NOT_FOUND' && r.detail.includes('xn--')),
    expect('host có dấu (SOCKS5) → NOT_FOUND, tra bằng punycode', draft('socks5', 'tên-miền.invalid', 1080), (r) => r.error === 'NOT_FOUND' && r.detail.includes('xn--')),
    expect('cổng 407 đóng → REFUSED (không nhầm mã 407)', draft('http', L, 407), (r) => r.error === 'REFUSED'),
    expect('HTTP cần mật khẩu mà không nhập → AUTH_FAILED', draft('http', L, auth407.port), (r) => r.error === 'AUTH_FAILED'),
    expect('SOCKS5 cần mật khẩu mà không nhập → SOCKS_AUTH_FAILED', draft('socks5', L, socksAuth.port), (r) => r.error === 'SOCKS_AUTH_FAILED'),
    expect('HTTP ngắt kết nối ngay → OTHER, không treo', draft('http', L, dropper.port), (r) => r.error === 'OTHER' && r.ms < 3000),
    expect('SOCKS5 ngắt kết nối ngay → OTHER, không treo', draft('socks5', L, dropper.port), (r) => r.error === 'OTHER' && r.ms < 3000),
    expect('chọn HTTPS cho proxy HTTP → OTHER, không treo', draft('https', L, httpOk.port), (r) => r.error === 'OTHER' && r.ms < 3000),
    tlsProxy
      ? expect('proxy HTTPS (TLS tới proxy) ok', draft('https', 'localhost', tlsProxy.port), good)
      : console.log('SKIP proxy HTTPS: máy không có openssl')
  ])
  check('SOCKS5 để proxy tra tên miền (như Chrome)', seen.length > 0 && seen.every((t) => t === 3), seen)
} finally {
  ws?.close()
  const exited = new Promise((r) => child.once('exit', r))
  child.kill()
  await exited
  await sleep(300)
  rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
}
console.log(failures === 0 ? 'S12-REVIEW: ALL PASS' : `S12-REVIEW: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
