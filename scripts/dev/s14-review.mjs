// Kiểm tra bổ sung S14 (review) với Chrome thật: thư mục dữ liệu có dấu tiếng Việt + dấu cách,
// mở lại app khi Chrome còn chạy, đóng cửa sổ êm, đổi tuỳ chọn chặn vị trí giữa hai lần mở,
// Edge khi app chạy kèm __COMPAT_LAYER.
// Dữ liệu TẠM, chỉ tắt đúng các Chrome do script mở (lọc theo thư mục tạm).
// Cần `npm.cmd run build` trước. Chạy: node scripts/dev/s14-review.mjs
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const ROOT = resolve(import.meta.dirname, '../..')
const DIR = mkdtempSync(join(tmpdir(), 'bm s14r Phúc Đặng '))
// Chrome do app mở thừa kế socket của cổng debug (chỉ có khi test) → mỗi lần mở app dùng cổng mới.
let cdp = 9350
let failures = 0
function check(name, pass, detail) {
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${pass ? '' : ` — ${JSON.stringify(detail)}`}`)
  if (!pass) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function ps(script) {
  return execFileSync(
    'powershell',
    ['-NoProfile', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; ${script}`],
    { encoding: 'utf8', windowsHide: true, timeout: 20000 }
  ).trim()
}
/** Process chính (không có --type=) của trình duyệt dùng thư mục tạm này. */
function chromes(exe = 'chrome.exe') {
  const out = ps(
    `ConvertTo-Json -Compress @(Get-CimInstance Win32_Process -Filter "Name='${exe}'" | ` +
      `Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${basename(DIR)}') -and $_.CommandLine -notmatch '--type=' } | ` +
      `Select-Object ProcessId, CommandLine)`
  )
  return out ? JSON.parse(out) : []
}
const kill = (pid, ...flags) => {
  try {
    execFileSync('taskkill', ['/PID', String(pid), ...flags], {
      stdio: 'ignore',
      windowsHide: true
    })
    return true
  } catch {
    return false
  }
}

async function startApp() {
  const CDP = ++cdp
  const child = spawn(
    require('electron'),
    [ROOT, `--remote-debugging-port=${CDP}`, `--user-data-dir=${DIR}`],
    // Giả lập app được Windows mở qua lớp tương thích.
    { stdio: 'ignore', env: { ...process.env, __COMPAT_LAYER: 'DetectorsAppHealth' } }
  )
  let page
  for (let i = 0; i < 80 && !page; i++) {
    await sleep(250)
    page = await fetch(`http://127.0.0.1:${CDP}/json/list`, { signal: AbortSignal.timeout(2000) })
      .then((r) => r.json())
      .then((l) => l.find((t) => t.type === 'page'))
      .catch(() => undefined)
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((ok, no) => ((ws.onopen = ok), (ws.onerror = no)))
  const pending = new Map()
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data)
    pending.get(d.id)?.(d.result?.result?.value)
    pending.delete(d.id)
  }
  let seq = 0
  const ev = (expression) =>
    new Promise((ok) => {
      pending.set(++seq, ok)
      const params = { expression, awaitPromise: true, returnByValue: true }
      ws.send(JSON.stringify({ id: seq, method: 'Runtime.evaluate', params }))
    })
  const call = (ns, method, ...args) =>
    ev(`window.api.${ns}.${method}(...${JSON.stringify(args)}).then(
      (data) => ({ ok: true, data }), (e) => ({ ok: false, code: e.code, params: e.params }))`)
  for (let i = 0; i < 100; i++) {
    const chrome = (await ev(`window.api?.browsers.list()`))?.find?.((b) => b.id === 'chrome')
    if (chrome?.lastCheckedAt) break
    await sleep(100)
  }
  const stop = async () => {
    ws.close()
    const exited = new Promise((r) => child.once('exit', r))
    child.kill() // chỉ tắt app, không /T: Chrome phải sống tiếp (REVIEW C5)
    await exited
    await sleep(500)
  }
  return { call, stop }
}

let app
try {
  app = await startApp()
  const profile = (await app.call('profiles', 'create', { name: 'R', browserId: 'chrome' })).data
  const prefsFile = join(profile.userDataDir, 'Default', 'Preferences')
  const opts = { profileId: profile.id, incognito: false, blockLocation: true }
  const running = async () =>
    (await app.call('profiles', 'statuses')).data?.[profile.id]?.running === true
  const waitClosed = async (ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(200))
      if (!(await running())) return true
    return false
  }

  // --- Thư mục có dấu tiếng Việt + lockfile sót ---
  writeFileSync(join(profile.userDataDir, 'lockfile'), '')
  const first = await app.call('profiles', 'launch', opts)
  check('mở Chrome trong thư mục có dấu + lockfile sót', first.ok, first)
  const edge = (await app.call('profiles', 'create', { name: 'E', browserId: 'edge' })).data
  const edgeRun = await app.call('profiles', 'launch', { ...opts, profileId: edge.id })
  await sleep(4000)
  const edgeMain = chromes('msedge.exe')
  const edgeStatus = (await app.call('profiles', 'statuses')).data[edge.id]
  check(
    'Edge: app vẫn thấy đang chạy, đúng PID',
    edgeStatus?.running === true &&
      edgeMain.length === 1 &&
      edgeMain[0].ProcessId === edgeStatus.pid,
    [edgeRun, edgeStatus, edgeMain]
  )
  for (const e of edgeMain) kill(e.ProcessId, '/T', '/F')
  const main = chromes()
  check(
    'đúng 1 process chính, đúng thư mục có dấu',
    main.length === 1 && main[0].CommandLine.includes(profile.userDataDir),
    main
  )
  check('PID app báo = process chính của Chrome', main[0]?.ProcessId === first.data?.pid, [
    main[0]?.ProcessId,
    first.data
  ])

  // --- Mở lại app khi Chrome vẫn chạy ---
  await app.stop()
  check('tắt app: Chrome vẫn chạy', chromes().length === 1)
  app = await startApp()
  const before = readFileSync(prefsFile, 'utf8')
  const again = await app.call('profiles', 'launch', { ...opts, blockLocation: false })
  check(
    'mở lại app, bấm Mở khi Chrome còn chạy → PROFILE_ALREADY_RUNNING',
    again.code === 'PROFILE_ALREADY_RUNNING',
    again
  )
  check(
    'không đụng Preferences khi Chrome đang chạy',
    JSON.parse(before).profile.default_content_setting_values?.geolocation ===
      JSON.parse(readFileSync(prefsFile, 'utf8')).profile.default_content_setting_values
        ?.geolocation
  )
  const del = await app.call('profiles', 'delete', profile.id)
  check(
    'xoá profile khi Chrome còn chạy → báo lỗi, dữ liệu còn',
    !del.ok && existsSync(prefsFile),
    del
  )
  check('vẫn chỉ 1 Chrome', chromes().length === 1)

  // --- Đóng êm rồi mở lại, bỏ chặn vị trí ---
  const t = Date.now()
  let n = 1
  let sent = 0
  while (Date.now() - t < 10000 && n > 0) {
    // Đúng quy tắc D4: gửi lại 1 lần sau 2,5s nếu còn sống.
    if (sent === 0 || (sent === 1 && Date.now() - t > 2500)) {
      kill(main[0].ProcessId)
      sent++
    }
    await sleep(200)
    n = chromes().length
  }
  console.log(`INFO số lần gửi lệnh đóng: ${sent}, ~${Date.now() - t}ms`)
  check('taskkill không /T không /F (REVIEW D4) → Chrome đóng êm', n === 0, { sent, n })
  if (n > 0) kill(main[0].ProcessId, '/T', '/F')
  check('profile mồ côi bị tắt tay → về đã đóng dưới 5s (S15)', await waitClosed(5000))
  const second = await app.call('profiles', 'launch', { ...opts, blockLocation: false })
  check('Chrome đã đóng → mở lại được', second.ok, second)
  await sleep(3000)
  const geo = JSON.parse(readFileSync(prefsFile, 'utf8')).profile.default_content_setting_values
    ?.geolocation
  check('bỏ chặn vị trí → key geolocation bị xoá', geo === undefined, geo)
  check('đang chạy theo statuses', await running())

  kill(second.data.pid)
  if (!(await waitClosed(2500))) kill(second.data.pid)
  check('Chrome đóng → statuses về đóng', await waitClosed(5000))
  await sleep(1000)
  const removed = await app.call('profiles', 'delete', profile.id)
  check(
    'xoá profile trong thư mục có dấu → xoá sạch',
    removed.ok && !existsSync(profile.userDataDir),
    removed
  )
} finally {
  for (const c of [...chromes(), ...chromes('msedge.exe')]) kill(c.ProcessId, '/T', '/F')
  await app?.stop()
  rmSync(DIR, { recursive: true, force: true, maxRetries: 8, retryDelay: 500 })
  if (existsSync(DIR)) console.log('Chưa xoá được thư mục tạm:', DIR)
}
console.log(failures === 0 ? 'S14-REVIEW: ALL PASS' : `S14-REVIEW: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
