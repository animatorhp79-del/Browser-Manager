// Script kiểm tra tạm S21 (không đưa vào build): profile gốc của trình duyệt.
// Chạy app build với --user-data-dir TẠM và LOCALAPPDATA trỏ tới thư mục TẠM
// chứa Local State giả — không bao giờ đụng thư mục gốc thật, và KHÔNG gọi
// mở profile gốc thành công (chỉ các ca bị từ chối trước khi spawn).
// Cần `npm.cmd run build` trước. Chạy: node scripts/dev/s21-check.mjs [shotDir]
import { spawn, spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'
import { parseLocalState, windowStatusKey } from '../../src/shared/native-profiles.ts'
import { parseNativeWindows } from '../../src/shared/process-scan.ts'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe')
const SHOT_DIR = process.argv[2] ?? join(tmpdir(), 'bm-s21-shots')
mkdirSync(SHOT_DIR, { recursive: true })
const CDP_PORT = 9417
const FAKE_EMAIL = 'bi-mat-s21@example.com'

let failures = 0
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!cond) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function waitFor(name, fn, timeout = 25000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    try {
      if (await fn()) return true
    } catch {}
    await sleep(200)
  }
  check(`chờ: ${name}`, false)
  return false
}

// ---------- parseLocalState: hàm thuần ----------
function parseChecks() {
  const normal = parseLocalState(
    JSON.stringify({
      profile: {
        info_cache: {
          Default: { name: 'Công việc', user_name: FAKE_EMAIL, gaia_name: 'Người Bí Mật' },
          'Profile 10': { name: 'Mười' },
          'Profile 2': { name: 'Hai' },
          'Profile 1': {},
          'System Profile': { name: 'System' },
          'Guest Profile': { name: 'Guest' },
          'Profile 3': { name: 'Tạm', is_ephemeral: true },
          '..': { name: 'Xấu' },
          'a\\b': { name: 'Xấu 2' },
          'a/b': { name: 'Xấu 3' },
          'C:evil': { name: 'Xấu 4' }
        }
      }
    })
  )
  check(
    'parse: thứ tự Default, Profile 1, 2, 10',
    normal.map((e) => e.dirName).join('|') === 'Default|Profile 1|Profile 2|Profile 10',
    normal.map((e) => e.dirName).join(',')
  )
  check('parse: tên có dấu giữ nguyên', normal[0].name === 'Công việc')
  check('parse: thiếu name dùng tên thư mục', normal[1].name === 'Profile 1')
  check(
    'parse: không lộ email/tên tài khoản',
    !JSON.stringify(normal).includes(FAKE_EMAIL) && !JSON.stringify(normal).includes('Bí Mật')
  )
  check('parse: thiếu info_cache → rỗng', parseLocalState('{}').length === 0)
  check('parse: thiếu profile → rỗng', parseLocalState('{"x":1}').length === 0)
  let threw = false
  try {
    parseLocalState('{hong json')
  } catch {
    threw = true
  }
  check('parse: JSON hỏng → ném lỗi (service coi là unreadable)', threw)
}

// ---------- parseNativeWindows: trình duyệt gốc nào đang có cửa sổ ----------
function windowChecks() {
  const roots = { chrome: 'C:\\Users\\Phúc\\Google\\Chrome\\User Data' }
  const row = (Name, CommandLine, Windows = ['7|Chrome.UserData.Profile4']) => ({
    ProcessId: 1,
    Name,
    CommandLine,
    Windows
  })
  const own = '"C:\\PF\\Chrome\\chrome.exe"'
  const cases = [
    ['Chrome gốc', row('chrome.exe', own), 'chrome:Profile4'],
    [
      'Chrome gốc ghi rõ thư mục mặc định',
      row('chrome.exe', `"C:\\c.exe" --user-data-dir="${roots.chrome}\\"`),
      'chrome:Profile4'
    ],
    [
      'Default không có đuôi, 1 cửa sổ là chuỗi đơn',
      row('chrome.exe', own, '7|Chrome'),
      'chrome:Default'
    ],
    [
      'ứng dụng web',
      row('chrome.exe', own, ['7|Chrome._crx_ab.UserData.Profile1', '8|Chrome._crx_ab']),
      'chrome:Profile1,chrome:Default'
    ],
    [
      'tên thư mục toàn dấu không thành Default',
      row('chrome.exe', own, ['7|Chrome.UserData.']),
      'chrome:'
    ],
    [
      'profile App',
      row('chrome.exe', '"C:\\c.exe" --user-data-dir=C:\\App\\profiles\\chrome\\x'),
      ''
    ],
    ['Edge chạy nền không cửa sổ', row('msedge.exe', '"C:\\e.exe" --no-startup-window', null), ''],
    ['process con', row('chrome.exe', '"C:\\c.exe" --type=renderer'), ''],
    [
      'Cốc Cốc',
      row('browser.exe', '"C:\\PF\\CocCoc\\Browser\\Application\\browser.exe"', ['9|Browser']),
      'coccoc:Default'
    ],
    [
      'Yandex cùng tên browser.exe',
      row('browser.exe', '"C:\\Yandex\\browser.exe" C:\\CocCoc\\a.html'),
      ''
    ],
    ['không đọc được dòng lệnh', row('chrome.exe', null), '']
  ]
  for (const [name, input, want] of cases) {
    const got = parseNativeWindows(JSON.stringify(input), roots)
      .map((item) => windowStatusKey(item.browserId, item.appId))
      .join()
    check(`cửa sổ gốc: ${name}`, got === want, got)
  }
}

// ---------- Cây thư mục gốc giả ----------
function writeLocalState(root, parts, infoCache, dirs) {
  const userData = join(root, ...parts)
  mkdirSync(userData, { recursive: true })
  for (const dir of dirs) mkdirSync(join(userData, dir), { recursive: true })
  writeFileSync(
    join(userData, 'Local State'),
    JSON.stringify({ profile: { info_cache: infoCache } }),
    'utf8'
  )
  return join(userData, 'Local State')
}

function snapshotTree(root) {
  const out = []
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name)
      const stat = statSync(path)
      if (stat.isDirectory()) walk(path)
      else out.push(`${path.slice(root.length)}:${stat.size}:${Math.round(stat.mtimeMs)}`)
    }
  }
  walk(root)
  return out.join('\n')
}

function browserPids() {
  const result = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Process chrome,msedge,browser -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id | ConvertTo-Json -Compress'
    ],
    { encoding: 'utf8', windowsHide: true, timeout: 15000 }
  )
  try {
    const parsed = JSON.parse(result.stdout.trim() || '[]')
    return new Set(Array.isArray(parsed) ? parsed : [parsed])
  } catch {
    return new Set()
  }
}

// ---------- Lái app qua CDP ----------
let ws
let send
let evaluate
const consoleErrors = []
async function connectRenderer() {
  let page = null
  for (let i = 0; i < 80 && !page; i++) {
    try {
      const targets = await (
        await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`, { signal: AbortSignal.timeout(2000) })
      ).json()
      page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
    } catch {}
    if (!page) await sleep(500)
  }
  if (!page) throw new Error('Không thấy trang renderer qua CDP')
  ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((res, rej) => {
    ws.onopen = res
    ws.onerror = rej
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
  send = (method, params = {}) =>
    new Promise((res) => {
      const id = ++seq
      pending.set(id, res)
      ws.send(JSON.stringify({ id, method, params }))
    })
  await send('Runtime.enable')
  await send('Page.enable')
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
const bodyText = () => evaluate(`document.body.textContent`)
const nativeCardCount = () =>
  evaluate(`document.querySelectorAll('[data-testid="native-profile-card"]').length`)
const appCardCount = () =>
  evaluate(`document.querySelectorAll('[data-testid="profile-card"]').length`)

async function screenshot(file) {
  const res = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(SHOT_DIR, file), Buffer.from(res.result.data, 'base64'))
  console.log(`INFO screenshot ${join(SHOT_DIR, file)}`)
}

const spawned = new Set()
function spawnApp(dataDir, localAppData) {
  const proc = spawn(
    ELECTRON,
    [ROOT, `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${dataDir}`],
    {
      cwd: ROOT,
      stdio: 'ignore',
      windowsHide: false,
      env: { ...process.env, LOCALAPPDATA: localAppData }
    }
  )
  spawned.add(proc)
  proc.on('exit', () => spawned.delete(proc))
  return proc
}
function waitExit(proc, timeout = 20000) {
  return new Promise((resolvePromise) => {
    if (proc.exitCode !== null) return resolvePromise(proc.exitCode)
    const timer = setTimeout(() => resolvePromise(null), timeout)
    proc.once('exit', (code) => {
      clearTimeout(timer)
      resolvePromise(code)
    })
  })
}
async function launchApp(dataDir, localAppData) {
  const proc = spawnApp(dataDir, localAppData)
  await connectRenderer()
  await waitFor('renderer có window.api', () => evaluate(`!!window.api`))
  return proc
}
async function closeApp(proc) {
  await evaluate(`setTimeout(() => window.api.window.close(), 300); 'sent'`).catch(() => {})
  try {
    ws?.close()
  } catch {}
  const code = await waitExit(proc)
  if (code === null) {
    proc.kill()
    await waitExit(proc, 5000)
  }
  await sleep(800)
}

async function clickButtonByText(text) {
  return evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(
      (b) => b.textContent.trim() === ${JSON.stringify(text)}
    )
    if (!btn) return false
    btn.click()
    return true
  })()`)
}
async function setSearch(text) {
  await evaluate(`(() => {
    const input = document.querySelector('[data-testid="profile-search"]')
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, ${JSON.stringify(text)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  await sleep(450)
}

const stamp = Date.now()
const fakeRoot = join(tmpdir(), `bm s21 local ${stamp}`)
const dataDir = join(tmpdir(), `bm s21 data ${stamp}`)
mkdirSync(fakeRoot, { recursive: true })
mkdirSync(dataDir, { recursive: true })

let edgeLocalState = null
try {
  parseChecks()
  windowChecks()

  writeLocalState(
    fakeRoot,
    ['Google', 'Chrome', 'User Data'],
    {
      Default: { name: 'Công việc', user_name: FAKE_EMAIL, gaia_name: 'Người Bí Mật' },
      'Profile 10': { name: 'Mười' },
      'Profile 2': { name: 'Hai' },
      'Profile 99': { name: 'Thư mục không tồn tại' },
      'System Profile': { name: 'System' },
      'Guest Profile': { name: 'Guest' }
    },
    ['Default', 'Profile 10', 'Profile 2']
  )
  edgeLocalState = writeLocalState(
    fakeRoot,
    ['Microsoft', 'Edge', 'User Data'],
    { Default: { name: 'Edge Chính', user_name: FAKE_EMAIL } },
    ['Default']
  )
  writeLocalState(
    fakeRoot,
    ['CocCoc', 'Browser', 'User Data'],
    { 'Profile 1': { name: 'Cốc Cốc Một' } },
    ['Profile 1']
  )

  // ===== Pha A: 3 trình duyệt giả, 0 profile App =====
  let proc = await launchApp(dataDir, fakeRoot)
  await waitFor('5 thẻ profile gốc', async () => (await nativeCardCount()) === 5)
  check('0 profile App + có profile gốc → hiện lưới', (await nativeCardCount()) === 5)
  check('không hiện trạng thái rỗng', !(await bodyText()).includes('Chưa có profile nào'))
  const domInfo = await evaluate(`(() => ({
    nativeBadges: [...document.querySelectorAll('[data-testid="native-profile-card"]')].map(
      (c) => c.textContent.includes('Trình duyệt gốc')
    ),
    order: [...document.querySelectorAll('[data-testid="native-profile-card"]')].map(
      (c) => c.dataset.browserId + ':' + c.dataset.dirName
    ),
    lockLines: [...document.querySelectorAll('[data-testid="native-profile-card"]')].filter(
      (c) => c.textContent.includes('Proxy: dùng tiện ích trong trình duyệt')
    ).length,
    deleteButtons: [...document.querySelectorAll('[data-testid="native-profile-card"] button')].filter(
      (b) => (b.getAttribute('aria-label') ?? '').includes('Xoá')
    ).length,
    header: document.querySelector('h1')?.parentElement?.textContent ?? '',
    sidebar: document.querySelector('aside')?.textContent ?? ''
  }))()`)
  check(
    'thứ tự Chrome(Default,2,10) → Edge → Cốc Cốc',
    domInfo.order.join('|') ===
      'chrome:Default|chrome:Profile 2|chrome:Profile 10|edge:Default|coccoc:Profile 1',
    domInfo.order.join(',')
  )
  check('mọi thẻ gốc có nhãn Trình duyệt gốc', domInfo.nativeBadges.every(Boolean))
  check('dòng proxy khoá đủ 5 thẻ', domInfo.lockLines === 5)
  check('thẻ gốc không có nút Xoá', domInfo.deleteButtons === 0)
  check(
    'header đếm cả profile gốc',
    domInfo.header.includes('5 profile được tìm thấy'),
    domInfo.header
  )
  check('sidebar đếm tổng 5', /Tất cả\s*5/.test(domInfo.sidebar.replace(/\s+/g, ' ')))

  const listResult = await api(`window.api.profiles.listNative()`)
  check('IPC listNative ok 5 profile', listResult.ok && listResult.value.profiles.length === 5)
  check(
    'IPC không chứa email giả',
    !JSON.stringify(listResult).includes(FAKE_EMAIL) &&
      !JSON.stringify(listResult).includes('Bí Mật')
  )
  check('DOM không chứa email giả', !(await bodyText()).includes(FAKE_EMAIL))

  // Tạo 1 profile App để kiểm tra lưới gộp + lọc.
  const created = await api(
    `window.api.profiles.create({ name: 'App Marketing', browserId: 'chrome', notes: 'ghi chú app' })`
  )
  check('tạo profile App qua API', created.ok)
  await evaluate(`location.reload(); 'reloading'`)
  await sleep(1500)
  await connectRenderer()
  await waitFor(
    '1 thẻ App + 5 thẻ gốc',
    async () => (await appCardCount()) === 1 && (await nativeCardCount()) === 5
  )
  const gridOrder = await evaluate(
    `[...document.querySelectorAll('[data-testid="profile-card"], [data-testid="native-profile-card"]')].map((c) => c.dataset.testid)`
  )
  check('lưới: profile App trước, gốc sau', gridOrder[0] === 'profile-card', gridOrder.join(','))
  check(
    'thẻ App có nhãn App',
    await evaluate(
      `document.querySelector('[data-testid="profile-card"]').textContent.includes('App')`
    )
  )
  check('header đếm 6', (await bodyText()).includes('6 profile được tìm thấy'))

  // Lọc nguồn × trạng thái × tìm kiếm.
  await clickButtonByText('Trình duyệt gốc')
  await sleep(400)
  check(
    'nguồn Trình duyệt gốc: chỉ thẻ gốc',
    (await appCardCount()) === 0 && (await nativeCardCount()) === 5
  )
  const statusDisabled = await evaluate(`(() => {
    const group = document.querySelector('[aria-label="Lọc theo trạng thái"]')
    return [...group.querySelectorAll('button')].some((b) => b.disabled)
  })()`)
  check('nguồn gốc: lọc trạng thái dùng được', statusDisabled === false)
  await clickButtonByText('App')
  await sleep(400)
  check('nguồn App: chỉ thẻ App', (await appCardCount()) === 1 && (await nativeCardCount()) === 0)
  await clickButtonByText('Mọi nguồn')
  await sleep(300)
  await clickButtonByText('Đang mở')
  await sleep(400)
  check('lọc Đang mở: không hiện profile gốc đang tắt', (await nativeCardCount()) === 0)
  await clickButtonByText('Đã đóng')
  await sleep(400)
  check('lọc Đã đóng: hiện đủ profile gốc đang tắt', (await nativeCardCount()) === 5)
  await clickButtonByText('Tất cả')
  await sleep(300)
  await setSearch('cong viec')
  check(
    'tìm không dấu ra profile gốc Công việc',
    (await nativeCardCount()) === 1 && (await appCardCount()) === 0
  )
  await setSearch('khong-co-dau-nay')
  await waitFor('trạng thái không khớp', async () =>
    (await bodyText()).includes('Không tìm thấy profile phù hợp')
  )
  await clickButtonByText('Xoá bộ lọc')
  await sleep(600)
  check(
    'Xoá bộ lọc về mặc định (1 App + 5 gốc)',
    (await appCardCount()) === 1 && (await nativeCardCount()) === 5
  )

  // Ghi chú: sửa qua modal Chi tiết + lỗi 501 qua IPC.
  await evaluate(`(() => {
    const card = document.querySelector('[data-testid="native-profile-card"][data-dir-name="Default"]')
    const btn = [...card.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Chi tiết')
    btn.click()
    return true
  })()`)
  await waitFor('modal chi tiết gốc', () =>
    evaluate(`!!document.querySelector('[data-testid="native-profile-modal"]')`)
  )
  const modalText = await evaluate(
    `document.querySelector('[data-testid="native-profile-modal"]').textContent`
  )
  check(
    'modal chi tiết đủ 4 ý giới hạn + đổi tên trong trình duyệt',
    modalText.includes('chạy chung một tiến trình') &&
      modalText.includes('tiện ích quản lý proxy') &&
      modalText.includes('WebRTC') &&
      modalText.includes('cài đặt quyền trang web') &&
      modalText.includes('Đổi tên trong trình duyệt')
  )
  await evaluate(`(() => {
    const ta = document.querySelector('[data-testid="native-profile-modal"] textarea')
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set
    setter.call(ta, 'ghi chú gốc quan trọng')
    ta.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  await sleep(300)
  await clickButtonByText('Lưu ghi chú')
  await waitFor('modal đóng sau lưu ghi chú', () =>
    evaluate(`!document.querySelector('[data-testid="native-profile-modal"]')`)
  )
  check('ghi chú hiện trên thẻ gốc', (await bodyText()).includes('ghi chú gốc quan trọng'))
  const tooLong = await api(
    `window.api.profiles.updateNativeNotes({ browserId: 'chrome', dirName: 'Default', notes: 'x'.repeat(501) })`
  )
  check(
    'ghi chú 501 ký tự → VALIDATION_ERROR field notes',
    !tooLong.ok && tooLong.code === 'VALIDATION_ERROR' && tooLong.params?.field === 'notes',
    JSON.stringify(tooLong)
  )

  // launch-native bị từ chối: không spawn process trình duyệt mới.
  const pidsBefore = browserPids()
  const badLaunches = [
    [
      `window.api.profiles.launchNative({ browserId: 'chrome', dirName: 'Profile 777', incognito: false })`,
      'NATIVE_PROFILE_NOT_FOUND',
      'dir lạ'
    ],
    [
      `window.api.profiles.launchNative({ browserId: 'chrome', dirName: '..\\\\x', incognito: false })`,
      'VALIDATION_ERROR',
      'dir ..\\x'
    ],
    [
      `window.api.profiles.launchNative({ browserId: 'chrome', dirName: 123, incognito: false })`,
      'VALIDATION_ERROR',
      'dir sai kiểu'
    ],
    [
      `window.api.profiles.launchNative({ browserId: 'firefox', dirName: 'Default', incognito: false })`,
      'VALIDATION_ERROR',
      'browser sai'
    ],
    [
      `window.api.profiles.launchNative({ browserId: 'chrome', dirName: 'Default', incognito: 'yes' })`,
      'VALIDATION_ERROR',
      'incognito sai kiểu'
    ]
  ]
  for (const [expr, code, name] of badLaunches) {
    const result = await api(expr)
    check(
      `launch-native ${name} → ${code}`,
      !result.ok && result.code === code,
      JSON.stringify(result)
    )
  }
  const appIdOps = [
    [`window.api.profiles.delete('chrome:Default')`, 'delete'],
    [`window.api.profiles.close('chrome:Default')`, 'close'],
    [
      `window.api.profiles.launch({ profileId: 'chrome:Default', incognito: false, blockLocation: false })`,
      'launch'
    ],
    [`window.api.profiles.update('chrome:Default', { notes: 'x' })`, 'update']
  ]
  for (const [expr, name] of appIdOps) {
    const result = await api(expr)
    check(
      `profiles:${name} id chrome:Default → PROFILE_NOT_FOUND`,
      !result.ok && result.code === 'PROFILE_NOT_FOUND',
      JSON.stringify(result)
    )
  }
  await sleep(2000)
  const pidsAfter = browserPids()
  const newPids = [...pidsAfter].filter((pid) => !pidsBefore.has(pid))
  check(
    'ca bị từ chối không spawn trình duyệt mới',
    newPids.length === 0,
    `pid mới: ${newPids.join(',')}`
  )

  // Local State Edge hỏng: 2 loại kia + App vẫn hiện, đúng 1 toast dù focus nhiều lần.
  writeFileSync(edgeLocalState, '{hong json', 'utf8')
  const snapshotAfterBreak = snapshotTree(fakeRoot)
  for (let i = 0; i < 3; i++) {
    await evaluate(`window.dispatchEvent(new Event('focus')); 'focused'`)
    await sleep(900)
  }
  await waitFor('thẻ Edge biến mất, còn 4 thẻ gốc', async () => (await nativeCardCount()) === 4)
  check(
    'Local State hỏng: Chrome/Cốc Cốc + App vẫn hiện',
    (await nativeCardCount()) === 4 && (await appCardCount()) === 1
  )
  const toastCount = await evaluate(
    `(document.body.textContent.match(/Không đọc được danh sách profile gốc/g) ?? []).length`
  )
  check('đúng 1 toast unreadable dù focus nhiều lần', toastCount === 1, `thấy ${toastCount}`)

  // Dark/light + 960x600 header không vỡ.
  await send('Emulation.setDeviceMetricsOverride', {
    width: 960,
    height: 600,
    deviceScaleFactor: 1,
    mobile: false
  })
  await sleep(600)
  const headerFit = await evaluate(`(() => {
    const groups = [...document.querySelectorAll('[role="group"]')]
    return {
      overflow: document.documentElement.scrollWidth > 960,
      groupsFit: groups.every((g) => g.getBoundingClientRect().right <= 961)
    }
  })()`)
  check(
    '960x600: header không vỡ',
    !headerFit.overflow && headerFit.groupsFit,
    JSON.stringify(headerFit)
  )
  await screenshot('s21-dark-960.png')
  await evaluate(`window.api.app.setSettings({ theme: 'light' }).then(() => location.reload())`)
  await sleep(1800)
  await connectRenderer()
  await waitFor('light: thẻ gốc hiện', async () => (await nativeCardCount()) === 4)
  await screenshot('s21-light-960.png')
  check(
    'light theme áp dụng',
    await evaluate(`document.documentElement.getAttribute('data-theme') === 'light'`)
  )
  await send('Emulation.clearDeviceMetricsOverride')
  await evaluate(`window.api.app.setSettings({ theme: 'dark' })`)

  const logPath = join(dataDir, 'logs', 'app.log')
  const logText = existsSync(logPath) ? readFileSync(logPath, 'utf8') : ''
  check(
    'app.log không chứa email giả',
    !logText.includes(FAKE_EMAIL) && !logText.includes('Bí Mật')
  )
  check(
    'không console error lạ',
    consoleErrors.length === 0,
    consoleErrors.join(' | ').slice(0, 300)
  )

  await closeApp(proc)
  check('cây thư mục gốc giả không đổi (size+mtime)', snapshotTree(fakeRoot) === snapshotAfterBreak)

  // Mở lại: ghi chú còn, DB đã lên user_version 2.
  proc = await launchApp(dataDir, fakeRoot)
  await waitFor('mở lại: thẻ gốc hiện', async () => (await nativeCardCount()) === 4)
  const notesAfter = await api(`window.api.profiles.listNative()`)
  const chromeDefault = notesAfter.value?.profiles.find(
    (p) => p.browserId === 'chrome' && p.dirName === 'Default'
  )
  check('ghi chú lưu, mở lại app vẫn còn', chromeDefault?.notes === 'ghi chú gốc quan trọng')
  await closeApp(proc)
  const db = new Database(join(dataDir, 'browser-manager.db'), { readonly: true })
  check('DB user_version = 2', db.pragma('user_version', { simple: true }) === 2)
  db.close()

  // ===== Pha B: không có thư mục gốc nào =====
  const emptyLocal = join(tmpdir(), `bm s21 empty local ${stamp}`)
  const emptyData = join(tmpdir(), `bm s21 empty data ${stamp}`)
  mkdirSync(emptyLocal, { recursive: true })
  mkdirSync(emptyData, { recursive: true })
  proc = await launchApp(emptyData, emptyLocal)
  await waitFor('trạng thái rỗng khi không có gốc + không App', async () =>
    (await bodyText()).includes('Chưa có profile nào')
  )
  check('không thư mục gốc: 0 thẻ gốc, hiện rỗng', (await nativeCardCount()) === 0)
  const createdB = await api(`window.api.profiles.create({ name: 'Chỉ App', browserId: 'edge' })`)
  const proxyB = await api(
    `window.api.proxies.create({ name: 'Proxy B', type: 'http', host: '127.0.0.1', port: 18080 })`
  )
  check('pha B tạo profile + proxy', createdB.ok && proxyB.ok)
  await closeApp(proc)

  // ===== Pha C: DB v1 có profile + proxy → lên v2 dữ liệu nguyên =====
  const dbPath = join(emptyData, 'browser-manager.db')
  const downgrade = new Database(dbPath)
  downgrade.exec('DROP TABLE native_profiles')
  downgrade.pragma('user_version = 1')
  downgrade.close()
  proc = await launchApp(emptyData, emptyLocal)
  await waitFor('pha C thẻ App hiện', async () => (await appCardCount()) === 1)
  const profilesC = await api(`window.api.profiles.list()`)
  const proxiesC = await api(`window.api.proxies.list()`)
  check(
    'nâng cấp v1→v2: profile + proxy cũ còn nguyên',
    profilesC.value?.length === 1 && proxiesC.value?.length === 1
  )
  await closeApp(proc)
  const dbC = new Database(dbPath, { readonly: true })
  check('pha C DB user_version = 2', dbC.pragma('user_version', { simple: true }) === 2)
  dbC.close()
  rmSync(emptyLocal, { recursive: true, force: true })
  rmSync(emptyData, { recursive: true, force: true })
} finally {
  for (const proc of [...spawned]) {
    try {
      proc.kill()
    } catch {}
  }
  await sleep(1000)
  rmSync(fakeRoot, { recursive: true, force: true })
  rmSync(dataDir, { recursive: true, force: true })
}

if (failures === 0) console.log('S21-CHECK: ALL PASS')
else {
  console.log(`S21-CHECK: ${failures} FAIL`)
  process.exit(1)
}
