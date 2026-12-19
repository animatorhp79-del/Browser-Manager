// Script kiểm tra tạm S12 (không đưa vào build): dựng proxy local thật
// (HTTP bằng proxy-chain, SOCKS5/SOCKS4 tự dựng tối thiểu) rồi gọi
// window.api.proxies.test/testDraft thật qua CDP với DB TẠM.
// Chạy qua scripts/dev/s12-run.ps1 (cần npm run build trước).
// Không in IP thật/mật khẩu test ra console.
import { readFileSync } from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import { join } from 'node:path'
import { Server as ProxyChainServer } from 'proxy-chain'

const PORT = Number(process.env.CDP_PORT ?? 9347)
const USER_DATA_DIR = process.argv[2]
if (!USER_DATA_DIR) throw new Error('Thiếu userDataDir')

const HTTP_USER = 's12user'
const HTTP_PASS = 'S12HttpSecret!42'
const HTTP_WRONG = 'S12WrongSecret!99'
const SOCKS_USER = 's12socks'
const SOCKS_PASS = 'S12SocksSecret!42'
const SOCKS_WRONG = 'S12SocksWrong!99'

let failures = 0
function check(name, pass, detail = '') {
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!pass) failures++
}

// ---------- SOCKS5/SOCKS4 server tối thiểu cho kiểm tra ----------
function bufferedReader(socket) {
  let buffer = Buffer.alloc(0)
  const waiters = []
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk])
    while (waiters.length > 0 && buffer.length >= waiters[0].n) {
      const waiter = waiters.shift()
      const out = buffer.subarray(0, waiter.n)
      buffer = buffer.subarray(waiter.n)
      waiter.resolve(out)
    }
  })
  return {
    read(n) {
      if (buffer.length >= n) {
        const out = buffer.subarray(0, n)
        buffer = buffer.subarray(n)
        return Promise.resolve(out)
      }
      return new Promise((resolve) => waiters.push({ n, resolve }))
    },
    rest() {
      const out = buffer
      buffer = Buffer.alloc(0)
      return out
    }
  }
}

function pipeToTarget(socket, reader, host, port, reply) {
  const target = net.connect(port, host, () => {
    socket.write(reply)
    const rest = reader.rest()
    if (rest.length > 0) target.write(rest)
    socket.pipe(target)
    target.pipe(socket)
  })
  target.on('error', () => socket.destroy())
  socket.on('error', () => target.destroy())
}

function startSocks5({ auth }) {
  const server = net.createServer(async (socket) => {
    socket.on('error', () => {})
    const reader = bufferedReader(socket)
    try {
      const greeting = await reader.read(2)
      await reader.read(greeting[1])
      if (auth) {
        socket.write(Buffer.from([5, 2]))
        const head = await reader.read(2)
        const user = (await reader.read(head[1])).toString()
        const plen = (await reader.read(1))[0]
        const pass = (await reader.read(plen)).toString()
        if (user !== SOCKS_USER || pass !== SOCKS_PASS) {
          socket.write(Buffer.from([1, 1]))
          socket.end()
          return
        }
        socket.write(Buffer.from([1, 0]))
      } else {
        socket.write(Buffer.from([5, 0]))
      }
      const req = await reader.read(4)
      let host
      if (req[3] === 1) {
        host = [...(await reader.read(4))].join('.')
      } else if (req[3] === 3) {
        const len = (await reader.read(1))[0]
        host = (await reader.read(len)).toString()
      } else {
        socket.destroy()
        return
      }
      const port = (await reader.read(2)).readUInt16BE(0)
      pipeToTarget(socket, reader, host, port, Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0]))
    } catch {
      socket.destroy()
    }
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }))
  })
}

function startSocks4() {
  const server = net.createServer(async (socket) => {
    socket.on('error', () => {})
    const reader = bufferedReader(socket)
    try {
      const head = await reader.read(8)
      const port = head.readUInt16BE(2)
      const ip = [...head.subarray(4, 8)]
      // userId kết thúc bằng 0
      let byte
      do {
        byte = (await reader.read(1))[0]
      } while (byte !== 0)
      let host = ip.join('.')
      if (ip[0] === 0 && ip[1] === 0 && ip[2] === 0 && ip[3] !== 0) {
        const chars = []
        do {
          byte = (await reader.read(1))[0]
          if (byte !== 0) chars.push(byte)
        } while (byte !== 0)
        host = Buffer.from(chars).toString()
      }
      pipeToTarget(socket, reader, host, port, Buffer.from([0, 90, 0, 0, 0, 0, 0, 0]))
    } catch {
      socket.destroy()
    }
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }))
  })
}

function startGarbageProxy() {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain' })
    res.end('hello not json')
  })
  server.on('connect', (req, socket) => {
    socket.end('HTTP/1.1 200 Connection Established\r\n\r\nGARBAGE')
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }))
  })
}

async function freePort() {
  const server = net.createServer()
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  await new Promise((resolve) => server.close(resolve))
  return port
}

// ---------- CDP ----------
async function connectWs(url) {
  const ws = new WebSocket(url)
  await new Promise((resolve, reject) => {
    ws.onopen = resolve
    ws.onerror = reject
  })
  let seq = 0
  const pending = new Map()
  ws.onmessage = (msg) => {
    const data = JSON.parse(msg.data)
    if (data.id && pending.has(data.id)) {
      pending.get(data.id)(data)
      pending.delete(data.id)
    }
  }
  const evaluate = async (expression) => {
    const id = ++seq
    const res = await new Promise((resolve) => {
      pending.set(id, resolve)
      ws.send(
        JSON.stringify({
          id,
          method: 'Runtime.evaluate',
          params: { expression, awaitPromise: true, returnByValue: true }
        })
      )
    })
    if (res.result?.exceptionDetails) {
      throw new Error(JSON.stringify(res.result.exceptionDetails).slice(0, 1000))
    }
    return res.result?.result?.value
  }
  return { ws, evaluate }
}

async function findPage() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      const targets = await res.json()
      const target = targets.find((t) => t.type === 'page')
      if (target?.webSocketDebuggerUrl) return target
    } catch {}
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('Không thấy renderer qua CDP')
}

// ---------- Dựng proxy local ----------
const httpProxy = new ProxyChainServer({ port: 0, host: '127.0.0.1' })
await httpProxy.listen()
const httpAuthProxy = new ProxyChainServer({
  port: 0,
  host: '127.0.0.1',
  prepareRequestFunction: ({ username, password }) => ({
    requestAuthentication: username !== HTTP_USER || password !== HTTP_PASS
  })
})
await httpAuthProxy.listen()
const socks5 = await startSocks5({ auth: false })
const socks5Auth = await startSocks5({ auth: true })
const socks4 = await startSocks4()
const garbage = await startGarbageProxy()
const closedPort = await freePort()

const page = await findPage()
const { evaluate: ev } = await connectWs(page.webSocketDebuggerUrl)
for (let i = 0; i < 40; i++) {
  if (await ev('Boolean(window.api && window.api.proxies && window.api.proxies.testDraft)')) break
  await new Promise((r) => setTimeout(r, 500))
}

const api = (expr) => ev(`(async () => { ${expr} })()`)
const create = (input) => api(`return await window.api.proxies.create(${JSON.stringify(input)})`)
const test = async (id) => {
  const started = Date.now()
  const result = await api(`return await window.api.proxies.test(${JSON.stringify(id)})`)
  return { result, elapsed: Date.now() - started }
}
const listOne = async (id) =>
  api(`const all = await window.api.proxies.list(); return all.find(p => p.id === ${JSON.stringify(id)}) ?? null`)

// 1. HTTP local không auth → ok, có ip/country/latency, lưu DB
const pHttp = await create({ name: 'S12 HTTP local', type: 'http', host: '127.0.0.1', port: httpProxy.port })
{
  const { result, elapsed } = await test(pHttp.id)
  check('HTTP local ok', result.ok === true && typeof result.ip === 'string' && result.ip.length > 0,
    `country=${result.country ?? ''} latencyMs=${result.latencyMs} elapsed=${elapsed}ms`)
  const saved = await listOne(pHttp.id)
  check('HTTP local lưu lastTest', saved?.lastTest?.ok === true && Boolean(saved.lastTest.ip) && typeof saved.lastTest.latencyMs === 'number')
}

// 2. testDraft không tên, không ghi DB
{
  const before = await api('return (await window.api.proxies.list()).length')
  const result = await api(
    `return await window.api.proxies.testDraft(${JSON.stringify({ type: 'http', host: '127.0.0.1', port: httpProxy.port })})`
  )
  const after = await api('return (await window.api.proxies.list()).length')
  check('testDraft ok + không ghi DB', result.ok === true && before === after)
}

// 3. Sai port → REFUSED < 8s, lưu thất bại
const pRefused = await create({ name: 'S12 refused', type: 'http', host: '127.0.0.1', port: closedPort })
{
  const { result, elapsed } = await test(pRefused.id)
  check('Sai port REFUSED <8s', result.ok === false && result.error === 'REFUSED' && elapsed < 8000,
    `elapsed=${elapsed}ms detail=${result.detail ?? ''}`)
  const saved = await listOne(pRefused.id)
  check('Thất bại vẫn lưu lastTest', saved?.lastTest?.ok === false && saved.lastTest.ip === null)
}

// 4. Host rác → NOT_FOUND
const pDns = await create({ name: 'S12 dns', type: 'http', host: 'khong-ton-tai-s12-xyz.invalid', port: 8080 })
{
  const { result, elapsed } = await test(pDns.id)
  check('Host rác NOT_FOUND', result.ok === false && result.error === 'NOT_FOUND',
    `elapsed=${elapsed}ms detail=${result.detail ?? ''}`)
}

// 5. HTTP auth đúng → ok; sai mật khẩu → AUTH_FAILED, detail không lộ mật khẩu
const pAuth = await create({
  name: 'S12 HTTP auth', type: 'http', host: '127.0.0.1', port: httpAuthProxy.port,
  username: HTTP_USER, password: HTTP_PASS
})
{
  const { result } = await test(pAuth.id)
  check('HTTP auth đúng ok', result.ok === true && Boolean(result.ip), `country=${result.country ?? ''}`)
}
const pAuthWrong = await create({
  name: 'S12 HTTP auth sai', type: 'http', host: '127.0.0.1', port: httpAuthProxy.port,
  username: HTTP_USER, password: HTTP_WRONG
})
{
  const { result, elapsed } = await test(pAuthWrong.id)
  check('HTTP auth sai AUTH_FAILED', result.ok === false && result.error === 'AUTH_FAILED' && elapsed < 8000,
    `elapsed=${elapsed}ms detail=${result.detail ?? ''}`)
  check('detail không lộ mật khẩu sai', !(result.detail ?? '').includes(HTTP_WRONG))
}

// 6. SOCKS5 local không auth + auth đúng/sai
const pSocks5 = await create({ name: 'S12 socks5', type: 'socks5', host: '127.0.0.1', port: socks5.port })
{
  const { result } = await test(pSocks5.id)
  check('SOCKS5 local ok', result.ok === true && Boolean(result.ip), `country=${result.country ?? ''} latencyMs=${result.latencyMs}`)
}
const pSocks5Auth = await create({
  name: 'S12 socks5 auth', type: 'socks5', host: '127.0.0.1', port: socks5Auth.port,
  username: SOCKS_USER, password: SOCKS_PASS
})
{
  const { result } = await test(pSocks5Auth.id)
  check('SOCKS5 auth đúng ok', result.ok === true && Boolean(result.ip))
}
const pSocks5Wrong = await create({
  name: 'S12 socks5 auth sai', type: 'socks5', host: '127.0.0.1', port: socks5Auth.port,
  username: SOCKS_USER, password: SOCKS_WRONG
})
{
  const { result, elapsed } = await test(pSocks5Wrong.id)
  check('SOCKS5 auth sai SOCKS_AUTH_FAILED',
    result.ok === false && result.error === 'SOCKS_AUTH_FAILED' && elapsed < 8000,
    `elapsed=${elapsed}ms detail=${result.detail ?? ''}`)
  check('detail socks không lộ mật khẩu', !(result.detail ?? '').includes(SOCKS_WRONG))
}

// 7. SOCKS4 có password → vẫn test ok + ghi chú detail
const pSocks4 = await create({
  name: 'S12 socks4', type: 'socks4', host: '127.0.0.1', port: socks4.port,
  username: SOCKS_USER, password: SOCKS_PASS
})
{
  const { result } = await test(pSocks4.id)
  check('SOCKS4 local ok + ghi chú password',
    result.ok === true && Boolean(result.ip) && (result.detail ?? '').includes('SOCKS4'),
    `detail=${result.detail ?? ''}`)
}

// 8. BAD_RESPONSE: proxy trả rác
const pGarbage = await create({ name: 'S12 garbage', type: 'http', host: '127.0.0.1', port: garbage.port })
{
  const { result, elapsed } = await test(pGarbage.id)
  check('Proxy trả rác BAD_RESPONSE', result.ok === false && result.error === 'BAD_RESPONSE',
    `elapsed=${elapsed}ms detail=${result.detail ?? ''}`)
}

// 9. IP không định tuyến → TIMEOUT ~8s không treo
const pTimeout = await create({ name: 'S12 timeout', type: 'http', host: '10.255.255.1', port: 8080 })
{
  const { result, elapsed } = await test(pTimeout.id)
  check('Host không định tuyến TIMEOUT ~8s',
    result.ok === false && result.error === 'TIMEOUT' && elapsed >= 7000 && elapsed < 9500,
    `elapsed=${elapsed}ms detail=${result.detail ?? ''}`)
}

// 10. proxyId lạ → throw PROXY_NOT_FOUND; id sai kiểu → VALIDATION_ERROR
{
  const notFound = await api(
    `try { await window.api.proxies.test('khong-ton-tai'); return { threw: false } }
     catch (e) { return { threw: true, code: e.code } }`
  )
  check('proxyId lạ throw PROXY_NOT_FOUND', notFound.threw === true && notFound.code === 'PROXY_NOT_FOUND')
  const badId = await api(
    `try { await window.api.proxies.test(123); return { threw: false } }
     catch (e) { return { threw: true, code: e.code, field: e.params && e.params.field } }`
  )
  check('id sai kiểu VALIDATION_ERROR', badId.threw === true && badId.code === 'VALIDATION_ERROR' && badId.field === 'id')
  const badDraft = await api(
    `try { await window.api.proxies.testDraft({ type: 'HTTP', host: '127.0.0.1', port: 8080 }); return { threw: false } }
     catch (e) { return { threw: true, code: e.code, field: e.params && e.params.field } }`
  )
  check('testDraft type sai VALIDATION_ERROR', badDraft.threw === true && badDraft.code === 'VALIDATION_ERROR' && badDraft.field === 'type')
}

// 11. Test 5 lần liên tiếp → ok hết, không rò socket phía proxy local
{
  let allOk = true
  for (let i = 0; i < 5; i++) {
    const { result } = await test(pHttp.id)
    if (!result.ok) allOk = false
  }
  await new Promise((r) => setTimeout(r, 1500))
  const open = httpProxy.connections ? httpProxy.connections.size : -1
  check('Test 5 lần liên tiếp ok + không rò socket', allOk && open === 0, `connections còn mở=${open}`)
}

// 12. Log không có mật khẩu, có che ***
{
  const logText = readFileSync(join(USER_DATA_DIR, 'logs', 'app.log'), 'utf8')
  const leaked = [HTTP_PASS, HTTP_WRONG, SOCKS_PASS, SOCKS_WRONG].filter((s) => logText.includes(s))
  check('app.log không chứa mật khẩu', leaked.length === 0)
  check('app.log có auth=user:***', logText.includes('auth=user:***'))
  check('app.log có dòng proxy test', logText.includes('proxy test http 127.0.0.1'))
}

// Không await đóng server: proxy-chain close có thể treo vì kết nối nửa đóng;
// process.exit ở dưới dọn sạch, ps1 dọn thư mục tạm + electron.
for (const { server } of [socks5, socks5Auth, socks4, garbage]) {
  server.closeAllConnections?.()
  server.close()
}

console.log(failures === 0 ? 'S12-CHECK: ALL PASS' : `S12-CHECK: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
