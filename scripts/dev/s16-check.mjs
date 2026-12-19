// Script kiểm tra tạm S16 (không đưa vào build): lái app build thật qua CDP với
// --user-data-dir tạm, dựng upstream proxy CÓ AUTH tại local (HTTP bằng
// proxy-chain, SOCKS5/SOCKS4 tự dựng) + marker server để chứng minh traffic
// của browser thật đi qua forwarder → upstream. Không đụng DB/profile thật.
// phase1: các ca mở/đóng + dialog thoát (Huỷ rồi Vẫn thoát, để lại browser mồ côi)
// phase2: mở lại app → proxy-lost badge/toast, đóng + mở lại qua forwarder mới.
import { execFile } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import net from 'node:net'
import tls from 'node:tls'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { Server as ProxyChainServer } from 'proxy-chain'

const execFileAsync = promisify(execFile)
const require = createRequire(import.meta.url)
const PORT = Number(process.env.CDP_PORT ?? 9378)
const APP_PID = Number(process.env.APP_PID ?? 0)
const PHASE = process.argv[2]
const DATA_DIR = process.argv[3]
const STATE_FILE = join(DATA_DIR, 's16-state.json')

const PASS1 = 'pass-mot-123'
const PASS2 = 'pass-hai-456'
const SPECIAL_USER = 'sp@cial/user#1'
const SPECIAL_PASS = 'p@ss:/ #%xyz'
const SOCKS_USER = 'socks-user'
const SOCKS_PASS = 'socks-pass-789'
const WRONG_PASS = 'sai-mat-khau-000'
const ALL_PASSWORDS = [PASS1, PASS2, SPECIAL_PASS, SOCKS_PASS, WRONG_PASS]

let failures = 0
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!cond) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function waitFor(name, fn, timeout = 20000, silent = false) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    try {
      if (await fn()) return Date.now() - start
    } catch {}
    await sleep(250)
  }
  if (!silent) check(`chờ: ${name}`, false)
  return -1
}

// ---------- Marker + upstream servers ----------
const markerHits = []
let markerServer
let markerPort = 0
function startMarker(port) {
  return new Promise((resolve) => {
    markerServer = http.createServer((req, res) => {
      markerHits.push(req.url)
      res.writeHead(200, { 'content-type': 'text/plain' })
      res.end(`marker:${req.url}`)
    })
    markerServer.listen(port, '127.0.0.1', () => {
      markerPort = markerServer.address().port
      resolve(markerPort)
    })
  })
}
const markerHit = (token) => markerHits.some((u) => u.includes(token))

function startHttpUpstream(credentials, port = 0) {
  const stats = { requests: 0, authOk: 0, authFail: 0, users: [] }
  const server = new ProxyChainServer({
    port,
    host: '127.0.0.1',
    verbose: false,
    prepareRequestFunction: ({ username, password }) => {
      stats.requests++
      if (username && credentials[username] === password) {
        stats.authOk++
        stats.users.push(username)
        return {}
      }
      stats.authFail++
      return { requestAuthentication: true }
    }
  })
  server.on('requestFailed', () => {})
  return server.listen().then(() => ({ server, port: server.port, stats }))
}

/** SOCKS5 server tối thiểu có auth user/pass; ghi lại destination hostname. */
function startSocks5Upstream(port = 0) {
  const stats = { connections: 0, authOk: 0, authFail: 0, destinations: [], users: [] }
  const server = net.createServer((socket) => {
    stats.connections++
    let stage = 'greeting'
    let buffer = Buffer.alloc(0)
    socket.on('error', () => socket.destroy())
    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk])
      try {
        if (stage === 'greeting') {
          if (buffer.length < 2) return
          const nMethods = buffer[1]
          if (buffer.length < 2 + nMethods) return
          buffer = buffer.subarray(2 + nMethods)
          socket.write(Buffer.from([0x05, 0x02])) // username/password
          stage = 'auth'
        }
        if (stage === 'auth') {
          if (buffer.length < 2) return
          const ulen = buffer[1]
          if (buffer.length < 2 + ulen + 1) return
          const user = buffer.subarray(2, 2 + ulen).toString()
          const plen = buffer[2 + ulen]
          if (buffer.length < 3 + ulen + plen) return
          const pass = buffer.subarray(3 + ulen, 3 + ulen + plen).toString()
          buffer = buffer.subarray(3 + ulen + plen)
          if (user === SOCKS_USER && pass === SOCKS_PASS) {
            stats.authOk++
            stats.users.push(user)
            socket.write(Buffer.from([0x01, 0x00]))
            stage = 'request'
          } else {
            stats.authFail++
            socket.end(Buffer.from([0x01, 0x01]))
            return
          }
        }
        if (stage === 'request') {
          if (buffer.length < 4) return
          const atyp = buffer[3]
          let host
          let offset
          if (atyp === 0x01) {
            if (buffer.length < 10) return
            host = [...buffer.subarray(4, 8)].join('.')
            offset = 8
          } else if (atyp === 0x03) {
            const len = buffer[4]
            if (buffer.length < 5 + len + 2) return
            host = buffer.subarray(5, 5 + len).toString()
            offset = 5 + len
          } else if (atyp === 0x04) {
            if (buffer.length < 22) return
            host = 'ipv6'
            offset = 20
          } else {
            socket.destroy()
            return
          }
          const destPort = buffer.readUInt16BE(offset)
          const rest = buffer.subarray(offset + 2)
          stats.destinations.push(`${host}:${destPort}`)
          const targetHost = host === 'marker.test' ? '127.0.0.1' : host
          const target = net.connect(destPort, targetHost, () => {
            socket.write(Buffer.from([0x05, 0x00, 0x00, 0x01, 127, 0, 0, 1, 0, 0]))
            if (rest.length) target.write(rest)
            socket.pipe(target)
            target.pipe(socket)
          })
          target.on('error', () => socket.destroy())
          stage = 'tunnel'
        }
      } catch {
        socket.destroy()
      }
    })
  })
  return new Promise((resolve) =>
    server.listen(port, '127.0.0.1', () =>
      resolve({ server, port: server.address().port, stats })
    )
  )
}

/** SOCKS4/4a server tối thiểu (chỉ userId). */
function startSocks4Upstream(port = 0) {
  const stats = { connections: 0, destinations: [], users: [] }
  const server = net.createServer((socket) => {
    stats.connections++
    let buffer = Buffer.alloc(0)
    let done = false
    socket.on('error', () => socket.destroy())
    socket.on('data', (chunk) => {
      if (done) return
      buffer = Buffer.concat([buffer, chunk])
      if (buffer.length < 8) return
      const destPort = buffer.readUInt16BE(2)
      const ip = [...buffer.subarray(4, 8)]
      const userEnd = buffer.indexOf(0, 8)
      if (userEnd === -1) return
      const user = buffer.subarray(8, userEnd).toString()
      let host = ip.join('.')
      let offset = userEnd + 1
      if (ip[0] === 0 && ip[1] === 0 && ip[2] === 0 && ip[3] !== 0) {
        const hostEnd = buffer.indexOf(0, offset)
        if (hostEnd === -1) return
        host = buffer.subarray(offset, hostEnd).toString()
        offset = hostEnd + 1
      }
      done = true
      stats.users.push(user)
      stats.destinations.push(`${host}:${destPort}`)
      const rest = buffer.subarray(offset)
      const targetHost = host === 'marker.test' ? '127.0.0.1' : host
      const target = net.connect(destPort, targetHost, () => {
        socket.write(Buffer.from([0x00, 90, 0, 0, 127, 0, 0, 1]))
        if (rest.length) target.write(rest)
        socket.pipe(target)
        target.pipe(socket)
      })
      target.on('error', () => socket.destroy())
    })
  })
  return new Promise((resolve) =>
    server.listen(port, '127.0.0.1', () =>
      resolve({ server, port: server.address().port, stats })
    )
  )
}

// ---------- CDP ----------
async function findPage() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`, {
        signal: AbortSignal.timeout(2000)
      })
      const targets = await res.json()
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
      if (page) return page
    } catch {}
    await sleep(500)
  }
  throw new Error('Không thấy trang renderer qua CDP')
}
let ws
let evaluate
const consoleErrors = []
async function connect() {
  const page = await findPage()
  ws = new WebSocket(page.webSocketDebuggerUrl)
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
    } else if (data.method === 'Runtime.consoleAPICalled' && data.params.type === 'error') {
      consoleErrors.push(data.params.args.map((a) => a.value ?? a.description ?? '').join(' '))
    }
  }
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const id = ++seq
      pending.set(id, resolve)
      ws.send(JSON.stringify({ id, method, params }))
    })
  evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    })
    const r = res.result
    if (r?.exceptionDetails) {
      return { __exception: r.exceptionDetails.exception?.description ?? r.exceptionDetails.text }
    }
    return r?.result?.value
  }
}
const api = (expr) =>
  evaluate(`(async () => {
    try { return { ok: true, value: await (${expr}) } }
    catch (e) { return { ok: false, code: e?.code ?? null, params: e?.params ?? null, message: String(e?.message ?? e) } }
  })()`)
const statuses = async () => (await api('window.api.profiles.statuses()')).value ?? {}
const isRunning = async (id) => (await statuses())[id]?.running === true
const pidAlive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
const toastTexts = () =>
  evaluate(
    `[...document.querySelectorAll('[role="status"],[role="alert"]')].map((e) => e.textContent).join(' | ')`
  )
const cardText = (id) =>
  evaluate(`document.querySelector('[data-profile-id="${id}"]')?.textContent ?? ''`)

async function chromeCommandLine(pid) {
  const script =
    `[Console]::OutputEncoding=[Text.Encoding]::UTF8; ` +
    `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`
  const { stdout } = await execFileAsync(
    'powershell',
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { windowsHide: true }
  )
  return stdout.trim()
}
function forwarderPortOf(commandLine) {
  const m = commandLine.match(/--proxy-server=http:\/\/127\.0\.0\.1:(\d+)/)
  return m ? Number(m[1]) : null
}
function portListening(port) {
  return new Promise((resolve) => {
    const socket = net.connect(port, '127.0.0.1')
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => resolve(false))
    setTimeout(() => {
      socket.destroy()
      resolve(false)
    }, 1500)
  })
}
async function appListeningPorts() {
  if (!APP_PID) return []
  const script =
    `Get-NetTCPConnection -State Listen -OwningProcess ${APP_PID} -ErrorAction SilentlyContinue | ` +
    `Select-Object -ExpandProperty LocalPort`
  try {
    const { stdout } = await execFileAsync(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true }
    )
    return stdout
      .split(/\r?\n/)
      .map((s) => Number(s.trim()))
      .filter(Boolean)
      .sort((a, b) => a - b)
  } catch {
    return []
  }
}
/** Request HTTP plain qua forwarder (proxy HTTP cục bộ) tới URL đích. */
function requestViaForwarder(port, url) {
  return new Promise((resolve) => {
    const req = http.request(
      { host: '127.0.0.1', port, path: url, method: 'GET', timeout: 10000 },
      (res) => {
        let body = ''
        res.on('data', (c) => (body += c))
        res.on('end', () => resolve({ status: res.statusCode, body }))
      }
    )
    req.on('error', (err) => resolve({ status: 0, body: String(err.message) }))
    req.on('timeout', () => {
      req.destroy()
      resolve({ status: 0, body: 'timeout' })
    })
    req.end()
  })
}
/** CONNECT tunnel qua forwarder + TLS tới host:port, GET path. */
function connectViaForwarder(port, host, destPort, path) {
  return new Promise((resolve) => {
    const req = http.request({ host: '127.0.0.1', port, method: 'CONNECT', path: `${host}:${destPort}`, timeout: 15000 })
    req.on('connect', (res, socket) => {
      if (res.statusCode !== 200) {
        socket.destroy()
        resolve({ status: res.statusCode, body: '' })
        return
      }
      const tlsSocket = tls.connect({ socket, servername: host }, () => {
        tlsSocket.write(`GET ${path} HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`)
      })
      let raw = ''
      tlsSocket.on('data', (c) => (raw += c))
      tlsSocket.on('end', () => {
        const status = Number(raw.match(/HTTP\/1\.[01] (\d+)/)?.[1] ?? 0)
        resolve({ status, body: raw.split('\r\n\r\n').slice(1).join('\r\n\r\n') })
      })
      tlsSocket.on('error', (err) => resolve({ status: 0, body: String(err.message) }))
    })
    req.on('error', (err) => resolve({ status: 0, body: String(err.message) }))
    req.on('timeout', () => {
      req.destroy()
      resolve({ status: 0, body: 'timeout' })
    })
    req.end()
  })
}
function setStartupUrl(profileId, url) {
  const prefsPath = join(DATA_DIR, 'profiles', 'chrome', profileId, 'Default', 'Preferences')
  const prefs = existsSync(prefsPath) ? JSON.parse(readFileSync(prefsPath, 'utf8')) : {}
  prefs.session = { restore_on_startup: 4, startup_urls: [url] }
  writeFileSync(prefsPath, JSON.stringify(prefs))
}
let inspectorEvaluate = null
async function mockQuitDialog(responses) {
  const inspectPort = Number(process.env.INSPECT_PORT ?? 0)
  if (!inspectPort) return false
  const list = await (await fetch(`http://127.0.0.1:${inspectPort}/json/list`)).json()
  const target = list.find((t) => t.webSocketDebuggerUrl)
  if (!target) return false
  const iws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    iws.onopen = resolve
    iws.onerror = reject
  })
  let seq = 0
  const pending = new Map()
  iws.onmessage = (msg) => {
    const data = JSON.parse(msg.data)
    if (data.id && pending.has(data.id)) {
      pending.get(data.id)(data)
      pending.delete(data.id)
    }
  }
  inspectorEvaluate = (expression) =>
    new Promise((resolve) => {
      const id = ++seq
      pending.set(id, resolve)
      iws.send(
        JSON.stringify({
          id,
          method: 'Runtime.evaluate',
          params: { expression, returnByValue: true }
        })
      )
    })
  const res = await inspectorEvaluate(
    `(() => {
      const { dialog } = process.mainModule.require('electron')
      globalThis.__bmDialogCalls = []
      globalThis.__bmDialogResponses = ${JSON.stringify(responses)}
      dialog.showMessageBox = async (...args) => {
        const opts = args[args.length - 1]
        globalThis.__bmDialogCalls.push({
          title: opts.title, message: opts.message, buttons: opts.buttons,
          cancelId: opts.cancelId, defaultId: opts.defaultId
        })
        return { response: globalThis.__bmDialogResponses.shift() ?? 1, checkboxChecked: false }
      }
      return 'mocked'
    })()`
  )
  return res.result?.result?.value === 'mocked'
}
async function dialogCalls() {
  if (!inspectorEvaluate) return []
  const res = await inspectorEvaluate('globalThis.__bmDialogCalls')
  return res.result?.result?.value ?? []
}
async function launch(profileId, incognito = false) {
  return api(
    `window.api.profiles.launch({profileId:'${profileId}',incognito:${incognito},blockLocation:true})`
  )
}
async function closeAndWait(profileId) {
  const res = await api(`window.api.profiles.close('${profileId}')`)
  await waitFor('profile đã đóng', async () => !(await isRunning(profileId)), 15000, true)
  return res
}

let up1, up2, socks5Up, socks4Up
async function startServers(ports = {}) {
  await startMarker(ports.marker ?? 0)
  up1 = await startHttpUpstream({ user1: PASS1, [SPECIAL_USER]: SPECIAL_PASS }, ports.up1 ?? 0)
  up2 = await startHttpUpstream({ user2: PASS2 }, ports.up2 ?? 0)
  socks5Up = await startSocks5Upstream(ports.socks5 ?? 0)
  socks4Up = await startSocks4Upstream(ports.socks4 ?? 0)
  return {
    marker: markerPort,
    up1: up1.port,
    up2: up2.port,
    socks5: socks5Up.port,
    socks4: socks4Up.port
  }
}

async function phase1() {
  const ports = await startServers()
  await connect()
  await waitFor('renderer sẵn sàng', async () =>
    evaluate(`typeof window.api?.profiles?.statuses === 'function'`)
  )

  const mkProxy = async (input) => (await api(`window.api.proxies.create(${JSON.stringify(input)})`)).value
  const proxyHttp1 = await mkProxy({ name: 'HTTP auth 1', type: 'http', host: '127.0.0.1', port: ports.up1, username: 'user1', password: PASS1 })
  const proxyHttp2 = await mkProxy({ name: 'HTTP auth 2', type: 'http', host: '127.0.0.1', port: ports.up2, username: 'user2', password: PASS2 })
  const proxySocks5 = await mkProxy({ name: 'SOCKS5 auth', type: 'socks5', host: '127.0.0.1', port: ports.socks5, username: SOCKS_USER, password: SOCKS_PASS })
  const proxySocks4 = await mkProxy({ name: 'SOCKS4 user', type: 'socks4', host: '127.0.0.1', port: ports.socks4, username: 'socks4user' })
  const proxySocks4Pass = await mkProxy({ name: 'SOCKS4 pass', type: 'socks4', host: '127.0.0.1', port: ports.socks4, username: 'socks4user', password: 'abc123' })
  const proxyWrong = await mkProxy({ name: 'HTTP sai pass', type: 'http', host: '127.0.0.1', port: ports.up1, username: 'user1', password: WRONG_PASS })
  const proxySpecial = await mkProxy({ name: 'HTTP special', type: 'http', host: '127.0.0.1', port: ports.up1, username: SPECIAL_USER, password: SPECIAL_PASS })
  const proxyGarbage = await mkProxy({ name: 'HTTP rác enc', type: 'http', host: '127.0.0.1', port: ports.up1, username: 'user1', password: PASS1 })
  check('tạo 8 proxy test', [proxyHttp1, proxyHttp2, proxySocks5, proxySocks4, proxySocks4Pass, proxyWrong, proxySpecial, proxyGarbage].every((p) => p?.id))

  const mkProfile = async (name, proxyId) =>
    (await api(`window.api.profiles.create({name:${JSON.stringify(name)},browserId:'chrome',proxyId:'${proxyId}',blockLocationDefault:true})`)).value
  const pHttp1 = await mkProfile('S16 HTTP1', proxyHttp1.id)
  const pHttp2 = await mkProfile('S16 HTTP2', proxyHttp2.id)
  const pSocks = await mkProfile('S16 SOCKS5', proxySocks5.id)
  const pSocks4 = await mkProfile('S16 SOCKS4', proxySocks4.id)
  const pSocks4Pass = await mkProfile('S16 SOCKS4P', proxySocks4Pass.id)
  const pWrong = await mkProfile('S16 Wrong', proxyWrong.id)
  const pSpecial = await mkProfile('S16 Special', proxySpecial.id)
  const pGarbage = await mkProfile('S16 Garbage', proxyGarbage.id)
  const pIncognito = await mkProfile('S16 Incognito', proxyHttp1.id)
  check('tạo 9 profile test', [pHttp1, pHttp2, pSocks, pSocks4, pSocks4Pass, pWrong, pSpecial, pGarbage, pIncognito].every((p) => p?.id))

  setStartupUrl(pHttp1.id, `http://127.0.0.1:${ports.marker}/http1`)
  setStartupUrl(pHttp2.id, `http://127.0.0.1:${ports.marker}/http2`)
  setStartupUrl(pSocks.id, `http://marker.test:${ports.marker}/socks5`)
  setStartupUrl(pSocks4.id, `http://marker.test:${ports.marker}/socks4`)
  setStartupUrl(pWrong.id, `http://127.0.0.1:${ports.marker}/wrong`)
  setStartupUrl(pSpecial.id, `http://127.0.0.1:${ports.marker}/special`)

  // --- HTTP auth: mở profile, traffic qua forwarder → upstream, không popup ---
  const launched1 = await launch(pHttp1.id)
  check('mở profile HTTP auth', launched1.ok, JSON.stringify(launched1))
  const pid1 = launched1.value?.pid
  await waitFor('traffic browser qua upstream HTTP auth', () => up1.stats.authOk > 0)
  check('traffic browser thật qua upstream HTTP auth (authOk, không popup)', up1.stats.users.includes('user1'), JSON.stringify(up1.stats))
  const cmd1 = await chromeCommandLine(pid1)
  const fwd1 = forwarderPortOf(cmd1)
  check('args --proxy-server=http://127.0.0.1:<forwarder>', Boolean(fwd1), cmd1.slice(0, 300))
  check('args bypass loopback + WebRTC D13', cmd1.includes('--proxy-bypass-list=<-loopback>') && cmd1.includes('--force-webrtc-ip-handling-policy=disable_non_proxied_udp'))
  check('args không chứa mật khẩu/username upstream', !cmd1.includes(PASS1) && !cmd1.includes('user1@'))
  const viaFwd = await requestViaForwarder(fwd1, `http://127.0.0.1:${ports.marker}/manual1`)
  check('request qua forwarder tới marker', viaFwd.status === 200 && viaFwd.body.includes('manual1'), JSON.stringify(viaFwd))
  const ipify = await connectViaForwarder(fwd1, 'api.ipify.org', 443, '/?format=json')
  check('CONNECT qua forwarder ra internet (ipify có ip)', ipify.status === 200 && /"ip"\s*:/.test(ipify.body), `status=${ipify.status} ${ipify.body.slice(0, 60)}`)

  // --- 2 profile 2 proxy auth cùng lúc ---
  const launched2 = await launch(pHttp2.id)
  check('mở profile HTTP auth 2 cùng lúc', launched2.ok)
  await waitFor('traffic http2 qua upstream2', () => up2.stats.authOk > 0)
  const cmd2 = await chromeCommandLine(launched2.value?.pid)
  const fwd2 = forwarderPortOf(cmd2)
  check('2 profile 2 forwarder port khác nhau, đúng upstream của mình',
    Boolean(fwd1 && fwd2 && fwd1 !== fwd2) && up2.stats.users.includes('user2'),
    `fwd1=${fwd1} fwd2=${fwd2}`)
  await closeAndWait(pHttp2.id)
  const released2 = await waitFor('port forwarder 2 giải phóng', async () => !(await portListening(fwd2)), 8000, true)
  check('đóng profile → port forwarder giải phóng', released2 >= 0)

  // --- Incognito + auth ---
  const launchedInc = await launch(pIncognito.id, true)
  check('mở incognito + proxy auth', launchedInc.ok)
  const cmdInc = await chromeCommandLine(launchedInc.value?.pid)
  const fwdInc = forwarderPortOf(cmdInc)
  check('incognito có --incognito + forwarder', cmdInc.includes('--incognito') && Boolean(fwdInc))
  const viaInc = await requestViaForwarder(fwdInc, `http://127.0.0.1:${ports.marker}/incognito`)
  check('forwarder incognito chuyển traffic đúng upstream', viaInc.status === 200 && markerHit('/incognito'))
  await closeAndWait(pIncognito.id)

  // Đóng HTTP1 để các ca sau sạch
  await closeAndWait(pHttp1.id)
  check('đóng HTTP1 → port giải phóng', !(await portListening(fwd1)))

  // --- SOCKS5 auth + DNS phía proxy (marker.test chỉ upstream biết) ---
  const launchedSocks = await launch(pSocks.id)
  check('mở profile SOCKS5 auth', launchedSocks.ok, JSON.stringify(launchedSocks))
  await waitFor('traffic socks5 qua upstream', () => socks5Up.stats.authOk > 0)
  check('SOCKS5 auth đúng user, traffic browser qua upstream',
    socks5Up.stats.users.includes(SOCKS_USER), JSON.stringify(socks5Up.stats.destinations.slice(0,5)))
  const cmdSocks0 = await chromeCommandLine(launchedSocks.value?.pid)
  const viaSocks = await requestViaForwarder(forwarderPortOf(cmdSocks0), `http://marker.test:${ports.marker}/socks5manual`)
  check('request qua forwarder SOCKS5 tới marker.test', viaSocks.status === 200 && markerHit('/socks5manual'), JSON.stringify(viaSocks))
  check('DNS phía proxy: upstream nhận hostname (marker.test + domain browser), không phải IP đã tra sẵn',
    socks5Up.stats.destinations.some((d) => d.startsWith('marker.test:')) &&
      socks5Up.stats.destinations.some((d) => /[a-z]\.com:/.test(d)),
    socks5Up.stats.destinations.slice(0,8).join(','))
  const cmdSocks = await chromeCommandLine(launchedSocks.value?.pid)
  const fwdSocks = forwarderPortOf(cmdSocks)
  await closeAndWait(pSocks.id)
  check('đóng SOCKS5 → port giải phóng', !(await portListening(fwdSocks)))

  // --- SOCKS4 chỉ userId / SOCKS4 có mật khẩu ---
  const launchedS4 = await launch(pSocks4.id)
  check('mở profile SOCKS4 userId', launchedS4.ok, JSON.stringify(launchedS4))
  await waitFor('traffic socks4 qua upstream', () => socks4Up.stats.connections > 0 && socks4Up.stats.users.includes('socks4user'))
  const cmdS40 = await chromeCommandLine(launchedS4.value?.pid)
  const viaS4 = await requestViaForwarder(forwarderPortOf(cmdS40), `http://marker.test:${ports.marker}/socks4manual`)
  check('request qua forwarder SOCKS4 tới marker.test', viaS4.status === 200 && markerHit('/socks4manual'), JSON.stringify(viaS4))
  check('SOCKS4 userId + hostname 4a tới upstream',
    socks4Up.stats.users.includes('socks4user') && socks4Up.stats.destinations.some((d) => d.startsWith('marker.test:')),
    socks4Up.stats.destinations.slice(0,8).join(','))
  await closeAndWait(pSocks4.id)
  const launchedS4P = await launch(pSocks4Pass.id)
  check('SOCKS4 có mật khẩu → PROXY_FORWARDER_FAILED rõ lý do',
    !launchedS4P.ok && launchedS4P.code === 'PROXY_FORWARDER_FAILED' && String(launchedS4P.params?.reason).includes('SOCKS4'),
    JSON.stringify(launchedS4P))
  check('SOCKS4P không chạy', !(await isRunning(pSocks4Pass.id)))

  // --- Mật khẩu ký tự đặc biệt ---
  const launchedSpecial = await launch(pSpecial.id)
  check('mở profile mật khẩu ký tự đặc biệt', launchedSpecial.ok, JSON.stringify(launchedSpecial))
  await waitFor('traffic special qua upstream', () => up1.stats.users.includes(SPECIAL_USER))
  check('upstream nhận đúng user đặc biệt', up1.stats.users.includes(SPECIAL_USER), up1.stats.users.join(','))
  await closeAndWait(pSpecial.id)

  // --- Sai mật khẩu: mở được, trang lỗi proxy, app không crash, đóng sạch ---
  const authFailBefore = up1.stats.authFail
  const launchedWrong = await launch(pWrong.id)
  check('sai mật khẩu vẫn mở profile (không crash)', launchedWrong.ok)
  const cmdWrong = await chromeCommandLine(launchedWrong.value?.pid)
  const fwdWrong = forwarderPortOf(cmdWrong)
  await waitFor('upstream từ chối auth', () => up1.stats.authFail > authFailBefore, 15000, true)
  check('upstream báo auth fail, marker wrong không tới', up1.stats.authFail > authFailBefore && !markerHit('/wrong'),
    `authFail=${up1.stats.authFail}`)
  check('app vẫn sống sau sai mật khẩu', (await api('window.api.app.getVersion()')).ok)
  await closeAndWait(pWrong.id)
  check('đóng profile sai mật khẩu → forwarder đóng', !(await portListening(fwdWrong)))

  // --- password_enc rác: toast lỗi, không spawn, không port sót ---
  const Database = require('better-sqlite3')
  const db = new Database(join(DATA_DIR, 'browser-manager.db'))
  db.prepare('UPDATE proxies SET password_enc = ? WHERE id = ?').run('!!!garbage!!!', proxyGarbage.id)
  db.close()
  const portsBefore = await appListeningPorts()
  const launchedGarbage = await launch(pGarbage.id)
  check('password_enc rác → PROXY_FORWARDER_FAILED không giải mã được',
    !launchedGarbage.ok && launchedGarbage.code === 'PROXY_FORWARDER_FAILED' &&
      String(launchedGarbage.params?.reason).includes('Không giải mã được mật khẩu'),
    JSON.stringify(launchedGarbage))
  check('garbage không spawn browser', !(await isRunning(pGarbage.id)))
  await sleep(800)
  const portsAfter = await appListeningPorts()
  check('garbage không để lại port forwarder sót',
    JSON.stringify(portsBefore) === JSON.stringify(portsAfter),
    `before=${portsBefore} after=${portsAfter}`)

  // --- Thoát app khi còn forwarder: Huỷ ở lại, Vẫn thoát thoát hẳn ---
  const orphanLaunch = await launch(pHttp1.id)
  check('mở lại HTTP1 để test thoát app + mồ côi', orphanLaunch.ok)
  const orphanPid = orphanLaunch.value?.pid
  await waitFor('HTTP1 chạy lại', () => isRunning(pHttp1.id))
  const cmdOrphan = await chromeCommandLine(orphanPid)
  const fwdOrphan = forwarderPortOf(cmdOrphan)
  check('forwarder mồ côi đang nghe', Boolean(fwdOrphan) && (await portListening(fwdOrphan)))
  writeFileSync(STATE_FILE, JSON.stringify({ ports, http1Id: pHttp1.id, orphanPid, fwdOrphan }))

  // Mock dialog native qua main inspector (phiên SSH không có desktop để
  // bấm nút thật): response 1 = Huỷ, 0 = Vẫn thoát.
  check('mock dialog thoát qua inspector', await mockQuitDialog([1, 0]))
  void evaluate(`window.api.window.close(); 'close-called'`)
  await sleep(1500)
  const calls1 = await dialogCalls()
  check('dialog thoát hiện đúng nội dung/nút/cancelId',
    calls1.length === 1 && calls1[0].buttons.join('|') === 'Vẫn thoát|Huỷ' &&
      calls1[0].cancelId === 1 && calls1[0].message.includes('mất kết nối proxy'),
    JSON.stringify(calls1))
  check('Huỷ → app vẫn chạy, profile vẫn mở, forwarder còn',
    (await api('window.api.app.getVersion()')).ok && (await isRunning(pHttp1.id)) && (await portListening(fwdOrphan)))

  void evaluate(`window.api.window.close(); 'close-called-2'`)
  // Vẫn thoát → app thoát ngay nên inspector đóng, không đọc lại calls được;
  // bằng chứng là forwarder đóng + app thoát (run.ps1 kiểm) mà không hỏi thêm.
  const fwdGone = await waitFor('forwarder đóng sau Vẫn thoát', async () => !(await portListening(fwdOrphan)), 10000, true)
  check('Vẫn thoát → forwarder đóng, không hỏi lần 2 (app thoát)', fwdGone >= 0)
  check('browser mồ côi vẫn chạy sau khi app thoát', pidAlive(orphanPid))
  check('không console error lạ', consoleErrors.length === 0, consoleErrors.join(' | '))
  console.log(`PHASE1 failures=${failures}`)
  process.exit(failures === 0 ? 0 : 1)
}

async function phase2() {
  const state = JSON.parse(readFileSync(STATE_FILE, 'utf8'))
  await startServers(state.ports)
  await connect()
  await waitFor('renderer sẵn sàng', async () =>
    evaluate(`typeof window.api?.profiles?.statuses === 'function'`)
  )
  const orphanMs = await waitFor('profile mồ côi đang mở', () => isRunning(state.http1Id), 15000)
  check('mở lại app → profile mồ côi vẫn đang mở', orphanMs >= 0)
  const st = (await statuses())[state.http1Id]
  check('statuses proxyLost=true cho mồ côi proxy auth', st?.proxyLost === true, JSON.stringify(st))
  check('pid mồ côi đúng pid cũ', st?.pid === state.orphanPid)
  // Reload để toast/badge theo statuses hiện chắc chắn
  await evaluate('location.reload()')
  await sleep(2500)
  const badgeMs = await waitFor('badge Mất proxy trên card', async () =>
    String(await cardText(state.http1Id)).includes('Mất proxy'), 10000, true)
  check('card hiện badge cảnh báo Mất proxy', badgeMs >= 0, String(await cardText(state.http1Id)).slice(0, 200))
  const toasts = String(await toastTexts())
  check('toast warning mất kết nối proxy xác thực', toasts.includes('mất kết nối proxy xác thực'), toasts)

  await closeAndWait(state.http1Id)
  check('đóng profile mồ côi', !(await isRunning(state.http1Id)))
  await sleep(600)
  check('badge Mất proxy biến mất sau đóng', !String(await cardText(state.http1Id)).includes('Mất proxy'))

  let relaunched = await launch(state.http1Id)
  for (let i = 0; i < 20 && !relaunched.ok && relaunched.code === 'PROFILE_ALREADY_RUNNING'; i++) {
    await sleep(1000)
    relaunched = await launch(state.http1Id)
  }
  check('mở lại qua forwarder mới', relaunched.ok, JSON.stringify(relaunched))
  await waitFor('traffic http1 pha2 qua upstream', () => up1.stats.authOk > 0)
  const st2 = (await statuses())[state.http1Id]
  check('mở lại proxyLost=false', st2?.proxyLost === false, JSON.stringify(st2))
  const cmd = await chromeCommandLine(relaunched.value?.pid)
  const fwd = forwarderPortOf(cmd)
  check('forwarder mới đang nghe', Boolean(fwd) && (await portListening(fwd)))
  await closeAndWait(state.http1Id)
  const released = await waitFor('port pha2 giải phóng', async () => !(await portListening(fwd)), 8000, true)
  check('đóng pha2 → port giải phóng', released >= 0)

  // Log không chứa mật khẩu
  const logPath = join(DATA_DIR, 'logs', 'app.log')
  const logText = existsSync(logPath) ? readFileSync(logPath, 'utf8') : ''
  const leaked = ALL_PASSWORDS.filter((p) => logText.includes(p) || logText.includes(encodeURIComponent(p)))
  check('app.log không chứa mật khẩu proxy', leaked.length === 0, leaked.join(','))
  check('log có dòng forwarder đã che ***', logText.includes('[forwarder]') && logText.includes('://***@'))
  check('không console error lạ', consoleErrors.length === 0, consoleErrors.join(' | '))
  console.log(`PHASE2 failures=${failures}`)
  void evaluate(`window.api.window.close(); 'close-called'`)
  await sleep(2000)
  process.exit(failures === 0 ? 0 : 1)
}

if (PHASE === 'phase1') await phase1()
else if (PHASE === 'phase2') await phase2()
else {
  console.error('Thiếu phase1/phase2')
  process.exit(2)
}
