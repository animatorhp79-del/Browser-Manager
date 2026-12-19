// Script kiểm tra tạm S11 (không đưa vào build): gọi window.api.proxies thật qua CDP
// + đọc/sửa DB TẠM trực tiếp (password_enc, last_test_*, làm hỏng base64).
// Chạy qua scripts/dev/s11-run.ps1 (app build + --user-data-dir tạm + --inspect cho main).
//   node scripts/dev/s11-check.mjs main <userDataDir>
//   node scripts/dev/s11-check.mjs smoke <userDataDir>
// Ca getProxyWithSecret cần hook tạm globalThis.__bmGetProxyWithSecret trong main
// (gắn tạm khi kiểm tra, gỡ trước khi commit — xem PROGRESS.md S11).
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const Database = require('better-sqlite3')

const PORT = Number(process.env.CDP_PORT ?? 9346)
const INSPECT_PORT = Number(process.env.INSPECT_PORT ?? 9231)
const MODE = process.argv[2] ?? 'main'
const USER_DATA_DIR = process.argv[3]
if (!USER_DATA_DIR) throw new Error('Thiếu userDataDir')

// Mật khẩu test giả, có dấu + ký tự đặc biệt. Không in ra log/console.
const SPECIAL = 'mật' + 'Khẩu@:/#%'

let failures = 0
function check(name, pass, detail = '') {
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!pass) failures++
}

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
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const id = ++seq
      pending.set(id, resolve)
      ws.send(JSON.stringify({ id, method, params }))
    })
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    })
    if (res.result?.exceptionDetails) {
      throw new Error(JSON.stringify(res.result.exceptionDetails).slice(0, 1000))
    }
    return res.result?.result?.value
  }
  return { ws, evaluate }
}

async function findTarget(port, predicate) {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`)
      const targets = await res.json()
      const target = targets.find(predicate)
      if (target?.webSocketDebuggerUrl) return target
    } catch {}
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`Không thấy target qua cổng ${port}`)
}

const page = await findTarget(PORT, (t) => t.type === 'page')
const renderer = await connectWs(page.webSocketDebuggerUrl)
const ev = renderer.evaluate

let apiReady = false
for (let i = 0; i < 100 && !apiReady; i++) {
  apiReady = await ev(`document.readyState === 'complete' && !!window.api?.proxies`).catch(
    () => false
  )
  if (!apiReady) await new Promise((r) => setTimeout(r, 100))
}
if (!apiReady) throw new Error('window.api không sẵn sàng sau 10s')

// Helper trong trang: bắt lỗi AppErrorLike thành {ok:false, code, params}.
await ev(`window.__t = async (fn) => {
  try { return { ok: true, data: await fn() } }
  catch (e) { return { ok: false, code: e && e.code, params: e && e.params } }
}`)

const dbPath = join(USER_DATA_DIR, 'browser-manager.db')

if (MODE === 'smoke') {
  const created = await ev(
    `window.__t(() => window.api.proxies.create({ name: 'Smoke', type: 'socks5', host: '9.9.9.9', port: 1080 }))`
  )
  check('smoke create', created.ok && created.data.hasPassword === false)
  const removed = await ev(
    `window.__t(() => window.api.proxies.delete(${JSON.stringify(created.data?.id)}))`
  )
  check('smoke delete affectedProfiles=0', removed.ok && removed.data.affectedProfiles === 0)
  const list = await ev(`window.api.proxies.list()`)
  check('smoke list rỗng sau xoá', Array.isArray(list) && list.length === 0)
  renderer.ws.close()
  console.log(failures === 0 ? 'S11-SMOKE: ALL PASS' : `S11-SMOKE: ${failures} FAIL`)
  process.exit(failures === 0 ? 0 : 1)
}

// --- Phase A: create + chuẩn hoá + hasPassword ---
const created = await ev(
  `window.__t(() => window.api.proxies.create({
     name: ' Proxy 1 ', type: 'http', host: '  1.2.3.4  ', port: 8080,
     username: ' user1 ', password: ${JSON.stringify(SPECIAL)}
   }))`
)
check('create trả Proxy', created.ok, created.ok ? '' : JSON.stringify(created))
const proxy = created.data ?? {}
check('name/host/username được trim', proxy.name === 'Proxy 1' && proxy.host === '1.2.3.4' && proxy.username === 'user1')
check('hasPassword=true', proxy.hasPassword === true)
check('không có trường password/passwordEnc', !('password' in proxy) && !('passwordEnc' in proxy))
check('createdAt dạng ISO Z', typeof proxy.createdAt === 'string' && proxy.createdAt.endsWith('Z'))

const list1 = await ev(`window.api.proxies.list()`)
const listed = list1.find((p) => p.id === proxy.id)
check('list hasPassword=true, không password', listed?.hasPassword === true && !('password' in listed))

// --- DB: password_enc là base64, không plaintext; giả lập kết quả test cũ ---
{
  const db = new Database(dbPath)
  try {
    const row = db.prepare('SELECT password_enc FROM proxies WHERE id = ?').get(proxy.id)
    const enc = row?.password_enc ?? ''
    check(
      'DB password_enc base64, không plaintext',
      /^[A-Za-z0-9+/]+={0,2}$/.test(enc) && enc.length > 20 && !enc.includes(SPECIAL)
    )
    db.prepare(
      `UPDATE proxies SET last_test_at = '2026-12-19T00:00:00.000Z', last_test_ip = '1.2.3.4',
         last_test_country = 'VN', last_test_ok = 1, last_test_latency_ms = 123 WHERE id = ?`
    ).run(proxy.id)
  } finally {
    db.close()
  }
}

// --- Phase B: update giữ/xoá mật khẩu, xoá test cũ khi đổi kết nối, lỗi ---
const base = { name: 'Proxy 1 đổi tên', type: 'http', host: '1.2.3.4', port: 8080, username: 'user1' }
const updName = await ev(
  `window.__t(() => window.api.proxies.update(${JSON.stringify(proxy.id)}, ${JSON.stringify(base)}))`
)
check('update không gửi password → hasPassword vẫn true', updName.ok && updName.data.hasPassword === true)
check('đổi tên không xoá kết quả test cũ', updName.data?.lastTest?.latencyMs === 123)

const updHost = await ev(
  `window.__t(() => window.api.proxies.update(${JSON.stringify(proxy.id)}, ${JSON.stringify({ ...base, host: '5.6.7.8' })}))`
)
check('đổi host → xoá kết quả test cũ', updHost.ok && updHost.data.lastTest === null)

const updEmptyPw = await ev(
  `window.__t(() => window.api.proxies.update(${JSON.stringify(proxy.id)}, ${JSON.stringify({ ...base, host: '5.6.7.8', password: '' })}))`
)
check("update password '' → giữ nguyên", updEmptyPw.ok && updEmptyPw.data.hasPassword === true)

const updClear = await ev(
  `window.__t(() => window.api.proxies.update(${JSON.stringify(proxy.id)}, ${JSON.stringify({ ...base, host: '5.6.7.8', password: 'x', clearPassword: true })}))`
)
check('clearPassword thắng password → hasPassword=false', updClear.ok && updClear.data.hasPassword === false)

const updSetPw = await ev(
  `window.__t(() => window.api.proxies.update(${JSON.stringify(proxy.id)}, {
     name: 'Proxy 1 đổi tên', type: 'http', host: '5.6.7.8', port: 8080,
     username: 'user1', password: ${JSON.stringify(SPECIAL)}
   }))`
)
check('update đặt lại password → hasPassword=true', updSetPw.ok && updSetPw.data.hasPassword === true)


const errType = await ev(
  `window.__t(() => window.api.proxies.create({ name: 'p', type: 'HTTP', host: '1.2.3.4', port: 8080 }))`
)
check("type 'HTTP' → VALIDATION_ERROR field type", !errType.ok && errType.code === 'VALIDATION_ERROR' && errType.params?.field === 'type')

const errPort = await ev(
  `window.__t(() => window.api.proxies.create({ name: 'p', type: 'http', host: '1.2.3.4', port: 70000 }))`
)
check('port 70000 → VALIDATION_ERROR field port', !errPort.ok && errPort.code === 'VALIDATION_ERROR' && errPort.params?.field === 'port')

const errUpd = await ev(
  `window.__t(() => window.api.proxies.update('khong-ton-tai', ${JSON.stringify(base)}))`
)
check('update id lạ → PROXY_NOT_FOUND', !errUpd.ok && errUpd.code === 'PROXY_NOT_FOUND')

const errDel = await ev(`window.__t(() => window.api.proxies.delete('khong-ton-tai'))`)
check('delete id lạ → PROXY_NOT_FOUND', !errDel.ok && errDel.code === 'PROXY_NOT_FOUND')

const noAuth = await ev(
  `window.__t(() => window.api.proxies.create({ name: 'Không auth', type: 'socks5', host: '2.2.2.2', port: 1080, username: '   ', password: '' }))`
)
check("username toàn khoảng trắng → null, password '' → hasPassword=false",
  noAuth.ok && noAuth.data.username === null && noAuth.data.hasPassword === false)
if (noAuth.ok) {
  const delNoAuth = await ev(`window.__t(() => window.api.proxies.delete(${JSON.stringify(noAuth.data.id)}))`)
  check('xoá proxy không profile → affectedProfiles=0', delNoAuth.ok && delNoAuth.data.affectedProfiles === 0)
}

// --- getProxyWithSecret qua hook tạm trong main (inspector), chỉ trả boolean ---
const mainTarget = await findTarget(INSPECT_PORT, () => true)
const main = await connectWs(mainTarget.webSocketDebuggerUrl)
const secretMatch = await main.evaluate(
  `globalThis.__bmGetProxyWithSecret(${JSON.stringify(proxy.id)}).password === ${JSON.stringify(SPECIAL)}`
)
check('getProxyWithSecret trả đúng mật khẩu đặc biệt y nguyên', secretMatch === true)

// --- Làm hỏng base64 trong DB → list vẫn chạy, decrypt null + log warn ---
{
  const db = new Database(dbPath)
  try {
    db.prepare('UPDATE proxies SET password_enc = ? WHERE id = ?').run('!!!rac-khong-phai-base64!!!', proxy.id)
  } finally {
    db.close()
  }
}
const list2 = await ev(`window.api.proxies.list()`)
check('DB password_enc rác → list vẫn chạy', list2.some((p) => p.id === proxy.id && p.hasPassword === true))
const secretNull = await main.evaluate(
  `globalThis.__bmGetProxyWithSecret(${JSON.stringify(proxy.id)}).password === null`
)
check('decrypt dữ liệu rác → null, không crash', secretNull === true)
main.ws.close()

// --- Gán proxy cho profile rồi xoá proxy → proxyId null, affectedProfiles=1 ---
const profile = await ev(
  `window.__t(() => window.api.profiles.create({ name: 'Profile S11', browserId: 'chrome', proxyId: ${JSON.stringify(proxy.id)} }))`
)
check('tạo profile gán proxy', profile.ok && profile.data.proxyId === proxy.id)
const deleted = await ev(`window.__t(() => window.api.proxies.delete(${JSON.stringify(proxy.id)}))`)
check('xoá proxy → affectedProfiles=1', deleted.ok && deleted.data.affectedProfiles === 1)
const profileAfter = await ev(`window.api.profiles.get(${JSON.stringify(profile.data?.id)})`)
check('profile.proxyId = null sau khi xoá proxy', profileAfter?.proxyId === null)
if (profile.ok) await ev(`window.__t(() => window.api.profiles.delete(${JSON.stringify(profile.data.id)}))`)

// --- Log: có warn giải mã, không chứa mật khẩu thật ---
const logPath = join(USER_DATA_DIR, 'logs', 'app.log')
const logText = existsSync(logPath) ? readFileSync(logPath, 'utf8') : ''
check('app.log có warn không giải mã được', logText.includes('Không giải mã được mật khẩu proxy'))
check('app.log không chứa mật khẩu thật', !logText.includes(SPECIAL))

const listEnd = await ev(`window.api.proxies.list()`)
check('dọn sạch: list proxy rỗng cuối test', Array.isArray(listEnd) && listEnd.length === 0)

renderer.ws.close()
console.log(failures === 0 ? 'S11-CHECK: ALL PASS' : `S11-CHECK: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
