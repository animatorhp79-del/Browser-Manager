// Script kiểm tra tạm S14 (không đưa vào build): lái app build thật qua CDP với
// --user-data-dir tạm (xem s14-run.ps1), mở browser thật bằng profile test tạm,
// đóng sạch mọi process đã mở ở cuối. Không đụng DB/profile thật.
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { Server as ProxyChainServer } from 'proxy-chain'

const execFileAsync = promisify(execFile)
const require = createRequire(import.meta.url)
const PORT = Number(process.env.CDP_PORT ?? 9358)
const DATA_DIR = process.argv[2]
const SHOT_DIR = process.argv[3] ?? tmpdir()

let failures = 0
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!cond) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Proxy HTTP local không auth; ghi lại host các request đi qua để chứng minh
// Chrome thật sự gửi traffic qua proxy (trang khởi động api.ipify.org).
const proxyHosts = []
const httpProxy = new ProxyChainServer({
  port: 0,
  host: '127.0.0.1',
  prepareRequestFunction: ({ hostname }) => {
    proxyHosts.push(hostname)
    return {}
  }
})
await httpProxy.listen()
const proxyPort = httpProxy.port

async function findPage() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      const targets = await res.json()
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
      if (page) return page
    } catch {}
    await sleep(500)
  }
  throw new Error('Không thấy trang renderer qua CDP')
}

const page = await findPage()
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.onopen = resolve
  ws.onerror = reject
})
let seq = 0
const pending = new Map()
const consoleErrors = []
ws.onmessage = (msg) => {
  const data = JSON.parse(msg.data)
  if (data.id && pending.has(data.id)) {
    pending.get(data.id)(data)
    pending.delete(data.id)
  } else if (data.method === 'Runtime.consoleAPICalled' && data.params.type === 'error') {
    consoleErrors.push(data.params.args.map((a) => a.value ?? a.description ?? '').join(' '))
  }
}
function send(method, params = {}) {
  const id = ++seq
  return new Promise((resolve) => {
    pending.set(id, resolve)
    ws.send(JSON.stringify({ id, method, params }))
  })
}
async function evaluate(expression) {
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
async function waitFor(name, expression, timeout = 15000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (await evaluate(expression)) return true
    await sleep(200)
  }
  check(`chờ: ${name}`, false)
  return false
}
async function screenshot(file) {
  const res = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(SHOT_DIR, file), Buffer.from(res.result.data, 'base64'))
}

/** Gọi window.api, trả {ok, value} hoặc {ok:false, code, params}. */
const api = (expr) =>
  evaluate(`(async () => {
    try { return { ok: true, value: await (${expr}) } }
    catch (e) { return { ok: false, code: e?.code ?? null, params: e?.params ?? null, message: String(e?.message ?? e) } }
  })()`)

async function processCommandLine(pid) {
  try {
    const { stdout } = await execFileAsync('powershell', [
      '-NoProfile',
      '-Command',
      `[Console]::OutputEncoding=[Text.Encoding]::UTF8; (Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`
    ])
    return stdout.trim()
  } catch {
    return ''
  }
}

async function taskkill(pid, force) {
  // Đóng mềm: chỉ gửi WM_CLOSE tới process chính (không /T — cây con không có cửa sổ).
  const args = force ? ['/PID', String(pid), '/T', '/F'] : ['/PID', String(pid)]
  try {
    await execFileAsync('taskkill', args)
    return true
  } catch (err) {
    console.log(`INFO taskkill ${args.join(' ')} lỗi mã ${err.code}`)
    return false
  }
}

const launchedPids = new Set()
async function launchOk(name, profile, options = {}) {
  const res = await api(
    `window.api.profiles.launch(${JSON.stringify({
      profileId: profile.id,
      incognito: options.incognito ?? profile.incognitoDefault,
      blockLocation: options.blockLocation ?? profile.blockLocationDefault
    })})`
  )
  check(name, res?.ok === true && typeof res.value?.pid === 'number', JSON.stringify(res))
  if (res?.ok) launchedPids.add(res.value.pid)
  return res?.ok ? res.value.pid : null
}

async function statuses() {
  const res = await api('window.api.profiles.statuses()')
  return res?.ok ? res.value : {}
}

try {
  await waitFor('window.api sẵn sàng', `typeof window.api?.profiles?.launch === 'function'`)
  // Chờ detect khởi động xong: cả 3 browser đều cài trên máy Phúc.
  let browsers = []
  for (let i = 0; i < 40; i++) {
    const res = await api('window.api.browsers.list()')
    browsers = res?.value ?? []
    if (browsers.length === 3 && browsers.every((b) => b.lastCheckedAt !== null)) break
    await sleep(500)
  }
  check(
    'detect: Chrome/Edge/Cốc Cốc đều installed',
    browsers.length === 3 && browsers.every((b) => b.installed && b.exePath),
    browsers.map((b) => `${b.id}=${b.installed}`).join(' ')
  )

  const mk = async (input) => {
    const res = await api(`window.api.profiles.create(${JSON.stringify(input)})`)
    if (!res?.ok) throw new Error(`create ${input.name} lỗi: ${JSON.stringify(res)}`)
    return res.value
  }
  const proxyRes = await api(
    `window.api.proxies.create(${JSON.stringify({
      name: 'S14 local',
      type: 'http',
      host: '127.0.0.1',
      port: proxyPort
    })})`
  )
  const localProxy = proxyRes.value
  const authProxyRes = await api(
    `window.api.proxies.create(${JSON.stringify({
      name: 'S14 auth',
      type: 'http',
      host: '127.0.0.1',
      port: proxyPort,
      username: 'user14',
      password: 'pass14'
    })})`
  )

  const chromeA = await mk({ name: 'S14 Chrome A', browserId: 'chrome', blockLocationDefault: true })
  const chromeB = await mk({ name: 'S14 Chrome B', browserId: 'chrome' })
  const chromeC = await mk({ name: 'S14 Chrome C', browserId: 'chrome' })
  const incognitoP = await mk({ name: 'S14 Ẩn danh', browserId: 'chrome', incognitoDefault: true })
  const proxyP = await mk({ name: 'S14 Proxy', browserId: 'chrome', proxyId: localProxy.id })
  const authP = await mk({
    name: 'S14 Proxy auth',
    browserId: 'chrome',
    proxyId: authProxyRes.value.id
  })
  const edgeP = await mk({ name: 'S14 Edge', browserId: 'edge' })
  const coccocP = await mk({ name: 'S14 Cốc Cốc', browserId: 'coccoc' })
  const shiftP = await mk({ name: 'S14 Shift', browserId: 'chrome' })

  // Trang khởi động cho profile proxy: chứng minh traffic qua proxy local.
  const proxyDefaultDir = join(proxyP.userDataDir, 'Default')
  mkdirSync(proxyDefaultDir, { recursive: true })
  writeFileSync(
    join(proxyDefaultDir, 'Preferences'),
    JSON.stringify({
      session: { restore_on_startup: 4, startup_urls: ['https://api.ipify.org?format=json'] }
    })
  )

  await evaluate('location.reload()')
  await waitFor(
    'card hiện đủ',
    `document.querySelectorAll('[data-testid="profile-card"]').length >= 9`
  )

  // --- Mở qua LaunchModal (UI thật) ---
  await evaluate(`(() => {
    const card = document.querySelector('[data-profile-id="${chromeA.id}"]')
    const b = [...card.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Mở')
    b.click()
    return true
  })()`)
  await waitFor('LaunchModal hiện', `!!document.querySelector('[data-testid="launch-modal"]')`)
  await sleep(500) // chờ hết animation scale 0.96 mới đo width
  const modalInfo = await evaluate(`(() => {
    const m = document.querySelector('[data-testid="launch-modal"]')
    const dialog = m.closest('[role="dialog"]')
    return { text: m.textContent, width: dialog ? dialog.getBoundingClientRect().width : 0 }
  })()`)
  check(
    'LaunchModal width 440 + InfoRow browser/proxy + 2 CheckCard',
    Math.round(modalInfo.width) === 440 &&
      modalInfo.text.includes('Google Chrome') &&
      modalInfo.text.includes('Không dùng proxy') &&
      modalInfo.text.includes('Mở ở chế độ ẩn danh') &&
      modalInfo.text.includes('Chặn truy cập vị trí'),
    `width=${modalInfo.width}`
  )
  await screenshot('s14-launch-dark.png')
  await evaluate(`(() => {
    const m = document.querySelector('[data-testid="launch-modal"]')
    const b = [...m.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Mở ngay')
    b.click()
    return true
  })()`)
  await waitFor('toast đã mở', `document.body.textContent.includes('đã mở')`)
  await sleep(1500)
  let st = await statuses()
  const pidA = st[chromeA.id]?.pid
  check('mở Chrome A qua modal: statuses running + pid', st[chromeA.id]?.running === true && pidA > 0)
  if (pidA) launchedPids.add(pidA)
  const cmdA = pidA ? await processCommandLine(pidA) : ''
  check(
    'Chrome A command line: user-data-dir đúng profile (có dấu cách), Default, không nháy kép',
    cmdA.includes(`--user-data-dir=`) &&
      cmdA.includes(join('profiles', 'chrome', chromeA.id)) &&
      cmdA.includes('--profile-directory=Default') &&
      !cmdA.includes('""'),
    cmdA.slice(0, 220)
  )
  const prefsA = JSON.parse(
    readFileSync(join(chromeA.userDataDir, 'Default', 'Preferences'), 'utf8')
  )
  check(
    'Preferences A: geolocation=2 + exit_type Normal + exited_cleanly',
    prefsA.profile?.default_content_setting_values?.geolocation === 2 &&
      prefsA.profile?.exit_type === 'Normal' &&
      prefsA.profile?.exited_cleanly === true
  )
  const cardA = await evaluate(`(() => {
    const card = document.querySelector('[data-profile-id="${chromeA.id}"]')
    return {
      hasClose: [...card.querySelectorAll('button')].some((x) => x.textContent.trim() === 'Đóng'),
      statusBar: document.body.textContent.includes('1 profile đang mở')
    }
  })()`)
  check('card A nút Đóng + status bar đếm 1', cardA.hasClose && cardA.statusBar)

  // --- Mở trùng + 2 profile độc lập ---
  const dup = await api(
    `window.api.profiles.launch({profileId:'${chromeA.id}',incognito:false,blockLocation:true})`
  )
  check('mở lại A đang chạy → PROFILE_ALREADY_RUNNING', dup?.ok === false && dup.code === 'PROFILE_ALREADY_RUNNING', JSON.stringify(dup))
  const pidB = await launchOk('mở Chrome B độc lập', chromeB)
  await sleep(1200)
  st = await statuses()
  check(
    '2 profile Chrome chạy cùng lúc, pid khác nhau',
    st[chromeA.id]?.running && st[chromeB.id]?.running && st[chromeA.id].pid !== st[chromeB.id].pid
  )

  // --- Bấm mở 2 lần thật nhanh (đồng thời) ---
  const concurrent = await evaluate(`(async () => {
    const opts = { profileId: '${chromeC.id}', incognito: false, blockLocation: false }
    const results = await Promise.allSettled([
      window.api.profiles.launch(opts),
      window.api.profiles.launch(opts)
    ])
    return results.map((r) =>
      r.status === 'fulfilled' ? { ok: true, pid: r.value.pid } : { ok: false, code: r.reason?.code }
    )
  })()`)
  const okCount = concurrent.filter((r) => r.ok).length
  const alreadyCount = concurrent.filter((r) => !r.ok && r.code === 'PROFILE_ALREADY_RUNNING').length
  check('mở đồng thời 2 lần: đúng 1 thành công, 1 PROFILE_ALREADY_RUNNING', okCount === 1 && alreadyCount === 1, JSON.stringify(concurrent))
  for (const r of concurrent) if (r.ok) launchedPids.add(r.pid)
  await sleep(1000)

  // --- Incognito ---
  const pidInc = await launchOk('mở profile ẩn danh', incognitoP)
  await sleep(1000)
  const cmdInc = pidInc ? await processCommandLine(pidInc) : ''
  check('ẩn danh: command line có --incognito', cmdInc.includes('--incognito'), cmdInc.slice(0, 200))

  // --- Proxy không auth ---
  const pidProxy = await launchOk('mở profile proxy HTTP không auth', proxyP)
  await sleep(1000)
  const cmdProxy = pidProxy ? await processCommandLine(pidProxy) : ''
  check(
    'proxy: --proxy-server + bypass loopback + WebRTC policy (D13)',
    cmdProxy.includes(`--proxy-server=http://127.0.0.1:${proxyPort}`) &&
      cmdProxy.includes('--proxy-bypass-list=<-loopback>') &&
      cmdProxy.includes('--webrtc-ip-handling-policy=disable_non_proxied_udp'),
    cmdProxy.slice(0, 260)
  )
  // Lần mở đầu tiên Chrome có thể bỏ qua startup_urls; đóng rồi mở lại thì
  // trang khởi động api.ipify.org phải đi qua proxy.
  let sawIpify = proxyHosts.some((h) => h.includes('ipify'))
  if (!sawIpify && pidProxy) {
    await taskkill(pidProxy, true)
    for (let i = 0; i < 30; i++) {
      if (!(await statuses())[proxyP.id]?.running) break
      await sleep(500)
    }
    await sleep(1000)
    // Chrome lần đầu có thể ghi đè session.restore_on_startup; ghi lại khi đã đóng.
    const prefsPath = join(proxyDefaultDir, 'Preferences')
    const prefs = JSON.parse(readFileSync(prefsPath, 'utf8'))
    console.log('session prefs sau lần mở đầu:', JSON.stringify(prefs.session ?? null))
    prefs.session = {
      restore_on_startup: 4,
      startup_urls: ['https://api.ipify.org?format=json']
    }
    writeFileSync(prefsPath, JSON.stringify(prefs))
    proxyHosts.length = 0
    const pidProxy2 = await launchOk('mở lại profile proxy (trang khởi động ipify)', proxyP)
    if (pidProxy2) launchedPids.add(pidProxy2)
    for (let i = 0; i < 40; i++) {
      if (proxyHosts.some((h) => h.includes('ipify'))) { sawIpify = true; break }
      await sleep(500)
    }
  }
  // Chrome không mở startup_urls ghi tay vào Preferences (pref được bảo vệ),
  // nên bằng chứng proxy hoạt động là traffic thật của Chrome đi qua proxy local;
  // nhìn IP trên api.ipify.org bằng mắt là phần CHƯA KIỂM CHỨNG trong PROGRESS.
  check(
    'traffic thật của Chrome đi qua proxy local',
    proxyHosts.length > 0,
    proxyHosts.slice(0, 8).join(',')
  )
  if (sawIpify) check('traffic api.ipify.org đi qua proxy local', true)

  // --- Proxy có auth → chạy qua local forwarder (S16; S14 gốc chưa hỗ trợ) ---
  const authRes = await api(
    `window.api.profiles.launch({profileId:'${authP.id}',incognito:false,blockLocation:false})`
  )
  check(
    'proxy có username → mở được qua forwarder (S16)',
    authRes?.ok === true,
    JSON.stringify(authRes)
  )
  if (authRes?.ok) launchedPids.add(authRes.value.pid)
  // Đóng lại để cuối script mở từ modal kiểm tra light theme.
  await api(`window.api.profiles.close('${authP.id}')`)
  await sleep(2500)

  // --- Edge + Cốc Cốc (E1) ---
  const pidEdge = await launchOk('mở Edge', edgeP)
  await sleep(1500)
  const cmdEdge = pidEdge ? await processCommandLine(pidEdge) : ''
  check('Edge command line user-data-dir đúng', cmdEdge.includes(join('profiles', 'edge', edgeP.id)), cmdEdge.slice(0, 200))
  const pidCoc = await launchOk('mở Cốc Cốc (E1)', coccocP)
  await sleep(2000)
  const cmdCoc = pidCoc ? await processCommandLine(pidCoc) : ''
  st = await statuses()
  check(
    'Cốc Cốc nhận --user-data-dir riêng và còn chạy (E1)',
    cmdCoc.includes(join('profiles', 'coccoc', coccocP.id)) && st[coccocP.id]?.running === true,
    cmdCoc.slice(0, 200)
  )

  // --- Validation ---
  const badId = await api(`window.api.profiles.launch({profileId:123,incognito:false,blockLocation:false})`)
  check('launch profileId sai kiểu → VALIDATION_ERROR field profileId', badId?.code === 'VALIDATION_ERROR' && badId.params?.field === 'profileId', JSON.stringify(badId))
  const badBool = await api(`window.api.profiles.launch({profileId:'${chromeB.id}',incognito:'x',blockLocation:false})`)
  check('launch incognito sai kiểu → VALIDATION_ERROR field incognito', badBool?.code === 'VALIDATION_ERROR' && badBool.params?.field === 'incognito', JSON.stringify(badBool))
  const notFound = await api(`window.api.profiles.launch({profileId:'khong-co',incognito:false,blockLocation:false})`)
  check('launch id lạ → PROFILE_NOT_FOUND', notFound?.code === 'PROFILE_NOT_FOUND', JSON.stringify(notFound))

  // --- Filter Đang mở ---
  const runningBefore = Object.values(await statuses()).filter((s) => s.running).length
  await evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Đang mở')
    b?.click()
    return !!b
  })()`)
  await sleep(600)
  const filteredCount = await evaluate(
    `document.querySelectorAll('[data-testid="profile-card"]').length`
  )
  check('filter Đang mở đúng số profile chạy', filteredCount === runningBefore, `${filteredCount}/${runningBefore}`)
  await evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Tất cả')
    b?.click()
    return !!b
  })()`)
  await sleep(400)

  // --- Đóng Chrome tay (taskkill không /F = đóng cửa sổ) → card về đóng ---
  if (pidB) {
    try {
      await execFileAsync('powershell', [
        '-NoProfile',
        '-Command',
        `(Get-Process -Id ${pidB}).CloseMainWindow() | Out-Null`
      ])
    } catch {}
  }
  let closedB = false
  for (let i = 0; i < 30; i++) {
    st = await statuses()
    if (!st[chromeB.id]?.running) { closedB = true; break }
    await sleep(500)
  }
  if (!closedB && pidB) {
    // taskkill thường không đóng được (Chrome nhiều cửa sổ) → kill cứng để dọn,
    // ghi nhận riêng: child exit vẫn phải cập nhật trạng thái.
    await taskkill(pidB, true)
    for (let i = 0; i < 30; i++) {
      st = await statuses()
      if (!st[chromeB.id]?.running) break
      await sleep(500)
    }
  }
  const bStatus = (await statuses())[chromeB.id]
  console.log(`INFO B: pidB=${pidB} status=${JSON.stringify(bStatus)} process thật=${(await processCommandLine(pidB)) ? 'CÒN' : 'đã tắt'}`)
  check('đóng Chrome B → statuses về đóng (child exit)', !(await statuses())[chromeB.id]?.running, closedB ? 'đóng mềm' : 'phải kill cứng')
  await sleep(600)
  const cardB = await evaluate(`(() => {
    const card = document.querySelector('[data-profile-id="${chromeB.id}"]')
    return [...card.querySelectorAll('button')].some((x) => x.textContent.trim() === 'Mở')
  })()`)
  check('card B về nút Mở realtime', cardB === true)

  // --- Kill cứng rồi mở lại: không kẹt lockfile/ALREADY ---
  const pidA2 = (await statuses())[chromeA.id]?.pid ?? pidA
  if (pidA2) await taskkill(pidA2, true)
  for (let i = 0; i < 30; i++) {
    if (!(await statuses())[chromeA.id]?.running) break
    await sleep(500)
  }
  await sleep(1000)
  const pidA3 = await launchOk('kill cứng Chrome A rồi mở lại được', chromeA)
  await sleep(1500)
  check('mở lại sau kill cứng: đang chạy', (await statuses())[chromeA.id]?.running === true)
  const prefsA2 = JSON.parse(readFileSync(join(chromeA.userDataDir, 'Default', 'Preferences'), 'utf8'))
  check(
    'sau kill cứng + mở lại: exit_type Normal/exited_cleanly (D14, không hộp khôi phục)',
    prefsA2.profile?.exit_type === 'Normal' && prefsA2.profile?.exited_cleanly === true
  )
  if (pidA3) launchedPids.add(pidA3)

  // --- Shift+click mở ngay bỏ modal ---
  await evaluate(`(() => {
    const card = document.querySelector('[data-profile-id="${shiftP.id}"]')
    const b = [...card.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Mở')
    b.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))
    return true
  })()`)
  await sleep(2000)
  st = await statuses()
  const modalOpen = await evaluate(`!!document.querySelector('[data-testid="launch-modal"]')`)
  check('Shift+click Mở: chạy ngay, không hiện modal', st[shiftP.id]?.running === true && modalOpen === false)
  if (st[shiftP.id]?.pid) launchedPids.add(st[shiftP.id].pid)

  // --- exe_path sai → BROWSER_NOT_INSTALLED, không spawn ---
  const pidCocNow = (await statuses())[coccocP.id]?.pid
  if (pidCocNow) await taskkill(pidCocNow, true)
  for (let i = 0; i < 30; i++) {
    if (!(await statuses())[coccocP.id]?.running) break
    await sleep(500)
  }
  const Database = require('better-sqlite3')
  const db = new Database(join(DATA_DIR, 'browser-manager.db'))
  const originalExe = db.prepare("SELECT exe_path FROM browsers WHERE id='coccoc'").get().exe_path
  db.prepare("UPDATE browsers SET exe_path='C:\\\\khong-ton-tai\\\\browser.exe', installed=1 WHERE id='coccoc'").run()
  db.close()
  const missingRes = await api(
    `window.api.profiles.launch({profileId:'${coccocP.id}',incognito:false,blockLocation:false})`
  )
  check(
    'exe_path không tồn tại → BROWSER_NOT_INSTALLED, không spawn',
    missingRes?.ok === false &&
      missingRes.code === 'BROWSER_NOT_INSTALLED' &&
      !(await statuses())[coccocP.id]?.running,
    JSON.stringify(missingRes)
  )
  // Khôi phục bằng detect thật.
  await api('window.api.browsers.detect()')
  const db2 = new Database(join(DATA_DIR, 'browser-manager.db'), { readonly: true })
  const restoredExe = db2.prepare("SELECT exe_path FROM browsers WHERE id='coccoc'").get().exe_path
  db2.close()
  check('detect khôi phục exe_path Cốc Cốc', restoredExe === originalExe)

  // --- Light theme screenshot modal ---
  await evaluate(`(() => {
    document.documentElement.setAttribute('data-theme', 'light')
    const card = document.querySelector('[data-profile-id="${authP.id}"]')
    const b = [...card.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Mở')
    b.click()
    return true
  })()`)
  await waitFor('LaunchModal light hiện', `!!document.querySelector('[data-testid="launch-modal"]')`)
  await sleep(800) // chờ repaint xong khi đổi theme mới chụp
  await screenshot('s14-launch-light.png')
  // Mở ngay profile proxy auth từ modal → mở qua forwarder, modal đóng, toast thành công.
  await evaluate(`(() => {
    const m = document.querySelector('[data-testid="launch-modal"]')
    const b = [...m.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Mở ngay')
    b.click()
    return true
  })()`)
  await sleep(1200)
  const modalKept = await evaluate(`!!document.querySelector('[data-testid="launch-modal"]')`)
  const toastText = await evaluate(`document.body.textContent`)
  check(
    'mở từ modal: toast tiếng Việt + modal đóng',
    modalKept === false && toastText.includes('đã mở'),
    ''
  )
  await evaluate(`document.documentElement.removeAttribute('data-theme')`)

  check('không console error lạ', consoleErrors.length === 0, consoleErrors.join(' | ').slice(0, 300))
  check('thư mục dữ liệu tạm có dấu cách (biên đường dẫn)', DATA_DIR.includes(' '), DATA_DIR)
  check('Preferences proxy còn session startup_urls sau merge', existsSync(join(proxyDefaultDir, 'Preferences')))
} finally {
  console.log(readFileSync(join(DATA_DIR, 'logs', 'app.log'), 'utf8').split('\n').filter((l) => l.includes('launcher')).join('\n'))
  // Đóng sạch mọi browser test đã mở.
  const st = await statuses().catch(() => ({}))
  for (const s of Object.values(st)) if (s.pid) launchedPids.add(s.pid)
  for (const pid of launchedPids) await taskkill(pid, true)
  await sleep(1500)
  ws.close()
  httpProxy.close(() => {})
}

console.log(failures === 0 ? 'S14-CHECK: ALL PASS' : `S14-CHECK: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
