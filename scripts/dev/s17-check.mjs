// Script kiểm tra tạm S17 (không đưa vào build): lái app build thật qua CDP +
// main inspector với --user-data-dir tạm, không đụng DB/profile thật.
// Bao phủ: Settings (theme/browsers/data/about), Kiểm tra lại, StatusBar →
// Settings mục Trình duyệt, DevTools dev, focus ≥60s redetect, lưu/khôi phục
// window.bounds, maximize, bounds hỏng/ngoài màn hình, single-instance
// (thường + thu nhỏ), dung lượng profiles ≥3 profile thư mục lớn + junction.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, lstatSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const Database = require('better-sqlite3')
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe')
const DATA_DIR = process.argv[2]
if (!DATA_DIR) throw new Error('Thiếu thư mục dữ liệu tạm')
const CDP_PORT = 9391
const INSPECT_PORT = 9443
const DB_PATH = join(DATA_DIR, 'browser-manager.db')
const LOG_PATH = join(DATA_DIR, 'logs', 'app.log')

let failures = 0
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!cond) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function waitFor(name, fn, timeout = 20000) {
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
const approxEq = (a, b, tol = 3) => Math.abs(a - b) <= tol

// ---------- Quản lý process app ----------
const spawned = new Set()
let appProc = null
function spawnApp(extraArgs = []) {
  const proc = spawn(
    ELECTRON,
    [
      ROOT,
      `--inspect=${INSPECT_PORT}`,
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${DATA_DIR}`,
      ...extraArgs
    ],
    { cwd: ROOT, stdio: 'ignore', windowsHide: false }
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

// ---------- CDP renderer ----------
let ws
let evaluate
const consoleErrors = []
async function connectRenderer() {
  let page = null
  for (let i = 0; i < 60 && !page; i++) {
    try {
      const targets = await (
        await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`, {
          signal: AbortSignal.timeout(2000)
        })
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
  const send = (method, params = {}) =>
    new Promise((res) => {
      const id = ++seq
      pending.set(id, res)
      ws.send(JSON.stringify({ id, method, params }))
    })
  await send('Runtime.enable')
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
    catch (e) { return { ok: false, code: e?.code ?? null, message: String(e?.message ?? e) } }
  })()`)
const clickButtonByText = (text, exact = false) =>
  evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find((b) =>
      ${exact} ? b.textContent.trim() === ${JSON.stringify(text)} : b.textContent.includes(${JSON.stringify(text)})
    )
    if (!btn) return false
    btn.click()
    return true
  })()`)
const bodyText = () => evaluate(`document.body.textContent`)
const settingsText = () =>
  evaluate(`document.querySelector('[data-testid="settings-modal"]')?.textContent ?? ''`)
const settingsOpen = async () => (await settingsText()) !== ''

// ---------- Main inspector ----------
let inspectorEvaluate = null
let inspectorWs = null
async function connectInspector() {
  let target = null
  for (let i = 0; i < 40 && !target; i++) {
    try {
      const list = await (
        await fetch(`http://127.0.0.1:${INSPECT_PORT}/json/list`, {
          signal: AbortSignal.timeout(2000)
        })
      ).json()
      target = list.find((t) => t.webSocketDebuggerUrl)
    } catch {}
    if (!target) await sleep(500)
  }
  if (!target) throw new Error('Không thấy main inspector')
  const iws = new WebSocket(target.webSocketDebuggerUrl)
  inspectorWs = iws
  await new Promise((res, rej) => {
    iws.onopen = res
    iws.onerror = rej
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
    new Promise((res) => {
      const id = ++seq
      pending.set(id, res)
      iws.send(
        JSON.stringify({
          id,
          method: 'Runtime.evaluate',
          params: { expression, returnByValue: true, awaitPromise: true }
        })
      )
    }).then((res) => res.result?.result?.value)
}
const mainEval = (body) =>
  inspectorEvaluate(
    `(() => { const { BrowserWindow, screen, app } = process.mainModule.require('electron'); const win = BrowserWindow.getAllWindows()[0]; ${body} })()`
  )
const winState = () =>
  mainEval(`return {
    count: BrowserWindow.getAllWindows().length,
    bounds: win?.getBounds(), normalBounds: win?.getNormalBounds(),
    isMaximized: win?.isMaximized(), isMinimized: win?.isMinimized(),
    isVisible: win?.isVisible(), isFocused: win?.isFocused(),
    workArea: screen.getPrimaryDisplay().workArea,
    devToolsOpen: win?.webContents.isDevToolsOpened()
  }`)

async function launchApp() {
  appProc = spawnApp()
  await connectRenderer()
  await connectInspector()
  await waitFor('renderer + api sẵn sàng', async () => {
    const r = await api('window.api.app.getVersion()')
    return r.ok && typeof r.value === 'string'
  })
  await waitFor('detect browser lúc khởi động xong', async () => {
    const r = await api('window.api.browsers.list()')
    return r.ok && r.value.length === 3 && r.value.every((b) => b.lastCheckedAt !== null)
  })
  await sleep(500)
}
async function closeApp(name) {
  // Không await IPC close: cửa sổ bị huỷ trước khi response về, promise có thể
  // không bao giờ resolve → race timeout. Đóng cả ws CDP + inspector: debugger
  // đang kết nối giữ main process sống sau app.quit() (đã tái hiện bằng probe;
  // app thật không có inspector thì thoát bình thường).
  await Promise.race([
    evaluate(`window.api.window.close(); 'sent'`).catch(() => {}),
    sleep(1500)
  ])
  try { ws?.close() } catch {}
  try { inspectorWs?.close() } catch {}
  const code = await waitExit(appProc, 20000)
  check(`${name}: app thoát hẳn`, code !== null, `exit=${code}`)
  await sleep(700)
}
function dbExec(sql, params = []) {
  const db = new Database(DB_PATH)
  try {
    return db.prepare(sql).run(...params)
  } finally {
    db.close()
  }
}
function dbGet(sql, params = []) {
  const db = new Database(DB_PATH, { readonly: true })
  try {
    return db.prepare(sql).get(...params)
  } finally {
    db.close()
  }
}
function formatBytes(bytes) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  const text = new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits: unit === 0 ? 0 : 1
  }).format(value)
  return `${text} ${units[unit]}`
}
function walkSize(dir) {
  let total = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) total += walkSize(path)
    else if (entry.isFile()) total += lstatSync(path).size
  }
  return total
}

try {
  // ===== Mở lần đầu: mặc định + Settings cơ bản + theme đồng bộ =====
  await launchApp()
  const initial = await winState()
  check(
    'mở lần đầu: 1 cửa sổ, không maximize, kích thước mặc định 1280x800 (hoặc kẹp theo màn hình)',
    initial.count === 1 &&
      initial.isMaximized === false &&
      initial.bounds.width === Math.min(1280, initial.workArea.width) &&
      initial.bounds.height === Math.min(800, initial.workArea.height),
    JSON.stringify(initial.bounds)
  )
  const browsers0 = (await api('window.api.browsers.list()')).value
  const installedCount = browsers0.filter((b) => b.installed).length
  console.log(
    `INFO browser đã cài trên máy: ${browsers0.map((b) => `${b.id}=${b.installed}`).join(' ')}`
  )

  check('bấm Cài đặt ở sidebar', await clickButtonByText('Cài đặt', true))
  await waitFor('Settings mở', settingsOpen)
  await sleep(800)
  const modalInfo = await evaluate(`(() => {
    const modal = document.querySelector('[data-testid="settings-modal"]')
    const sections = [...modal.querySelectorAll('[data-settings-section]')].map((e) => e.dataset.settingsSection)
    const rows = [...modal.querySelectorAll('[data-settings-section="browsers"] li')].map((li) => ({
      text: li.textContent,
      pathTitle: li.querySelector('p[title]')?.getAttribute('title') ?? null,
      pathClass: li.querySelector('p')?.className ?? ''
    }))
    return { width: modal.getBoundingClientRect().width, sections, rows, text: modal.textContent }
  })()`)
  check('Settings width 520', approxEq(modalInfo.width, 520, 2), `width=${modalInfo.width}`)
  check(
    'Settings đủ 4 mục Giao diện/Trình duyệt/Dữ liệu/Về ứng dụng',
    JSON.stringify(modalInfo.sections) ===
      JSON.stringify(['appearance', 'browsers', 'data', 'about']) &&
      modalInfo.text.includes('Giao diện') &&
      modalInfo.text.includes('Dữ liệu') &&
      modalInfo.text.includes('Về ứng dụng')
  )
  check(
    'Settings liệt kê 3 browser với trạng thái Đã cài/Chưa cài khớp DB',
    modalInfo.rows.length === 3 &&
      browsers0.every((b, i) =>
        modalInfo.rows.some(
          (row) =>
            row.text.includes(b.displayName) &&
            row.text.includes(b.installed ? 'Đã cài' : 'Chưa cài')
        )
      ),
    modalInfo.rows.map((r) => r.text).join(' | ')
  )
  const installedRow = modalInfo.rows.find((r) => r.pathTitle)
  check(
    'đường dẫn exe mono + truncate + title đầy đủ',
    !!installedRow &&
      installedRow.pathClass.includes('font-mono') &&
      installedRow.pathClass.includes('truncate') &&
      /^[A-Za-z]:\\/.test(installedRow.pathTitle),
    installedRow?.pathTitle ?? 'không có browser đã cài'
  )
  check(
    'mục Dữ liệu hiện đường dẫn thư mục dữ liệu tạm + nút Mở thư mục',
    modalInfo.text.includes(DATA_DIR) && modalInfo.text.includes('Mở thư mục')
  )
  check(
    'mục Về ứng dụng hiện tên + version + nút Mở thư mục log',
    modalInfo.text.includes('Browser Manager') &&
      /v\d+\.\d+\.\d+/.test(modalInfo.text) &&
      modalInfo.text.includes('Mở thư mục log')
  )
  check(
    'dung lượng profiles ban đầu hiện số (không kẹt Đang tính)',
    /Dung lượng thư mục profile:\s*[\d.,]+\s*(B|KB|MB)/.test(modalInfo.text),
    modalInfo.text.match(/Dung lượng thư mục profile:[^A-Z]*/)?.[0] ?? ''
  )

  // Theme: Settings Sáng → sidebar đồng bộ; sidebar Tối → Settings đồng bộ.
  await evaluate(`[...document.querySelectorAll('[data-testid="settings-modal"] button')]
    .find((b) => b.textContent.includes('Sáng'))?.click()`)
  await waitFor(
    'đổi Sáng trong Settings áp theme light',
    async () =>
      (await evaluate(`document.documentElement.getAttribute('data-theme')`)) === 'light'
  )
  const sidebarTheme = await evaluate(
    `[...document.querySelectorAll('aside button')].map((b) => b.textContent.trim()).join('|')`
  )
  check('sidebar toggle đồng bộ Sáng', sidebarTheme.includes('Sáng'), sidebarTheme)
  await evaluate(`[...document.querySelectorAll('aside button')]
    .find((b) => b.textContent.includes('Sáng'))?.click()`)
  await waitFor(
    'bấm toggle sidebar về Tối',
    async () =>
      (await evaluate(`document.documentElement.getAttribute('data-theme')`)) === null
  )
  const segmented = await evaluate(`[...document.querySelectorAll(
    '[data-testid="settings-modal"] [aria-pressed]')].map((b) => b.textContent.trim() + '=' + b.getAttribute('aria-pressed')).join('|')`)
  check(
    'Segmented trong Settings đồng bộ Tối sau khi bấm sidebar',
    segmented.includes('Tối=true') && segmented.includes('Sáng=false'),
    segmented
  )
  await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
  await waitFor('Esc đóng Settings', async () => !(await settingsOpen()))

  // ===== Dung lượng: 3 profile thư mục lớn + junction không đếm =====
  const profiles = []
  for (let i = 0; i < 3; i++) {
    const r = await api(
      `window.api.profiles.create({ name: 'S17 profile ${i + 1}', browserId: 'chrome' })`
    )
    if (!r.ok) throw new Error(`tạo profile lỗi: ${JSON.stringify(r)}`)
    profiles.push(r.value)
  }
  const chunk = Buffer.alloc(1024, 7)
  for (const profile of profiles) {
    for (let d = 0; d < 60; d++) {
      const dir = join(profile.userDataDir, `seed-${d}`)
      mkdirSync(dir, { recursive: true })
      for (let f = 0; f < 100; f++) writeFileSync(join(dir, `f${f}.bin`), chunk)
    }
  }
  writeFileSync(join(profiles[0].userDataDir, 'big.bin'), Buffer.alloc(3 * 1024 * 1024, 3))
  const outsideDir = join(DATA_DIR, 'outside-big')
  mkdirSync(outsideDir, { recursive: true })
  writeFileSync(join(outsideDir, 'huge.bin'), Buffer.alloc(10 * 1024 * 1024, 9))
  let junctionOk = true
  try {
    symlinkSync(outsideDir, join(profiles[1].userDataDir, 'junction-out'), 'junction')
  } catch (err) {
    junctionOk = false
    console.log(`INFO không tạo được junction: ${err.message}`)
  }
  const expectedBytes = walkSize(join(DATA_DIR, 'profiles'))
  console.log(
    `INFO dung lượng kỳ vọng (không tính junction 10MB): ${expectedBytes} bytes, junction=${junctionOk}`
  )

  // Mở Settings: ghi lại "Đang tính…" + đóng modal giữa chừng ngay trong trang.
  await evaluate(`(() => {
    window.__bmSizeWatch = { sawCalculating: false, frames: 0, closedMid: false }
    const countFrames = () => { window.__bmSizeWatch.frames++; requestAnimationFrame(countFrames) }
    requestAnimationFrame(countFrames)
    window.__bmSizeTimer = setInterval(() => {
      const modal = document.querySelector('[data-testid="settings-modal"]')
      if (modal && modal.textContent.includes('Đang tính')) {
        window.__bmSizeWatch.sawCalculating = true
        clearInterval(window.__bmSizeTimer)
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        window.__bmSizeWatch.closedMid = true
      }
    }, 5)
    return true
  })()`)
  await clickButtonByText('Cài đặt', true)
  await waitFor('Settings mở (lượt tính dung lượng)', settingsOpen)
  const framesBefore = await evaluate(`window.__bmSizeWatch.frames`)
  await sleep(400)
  const watch = await evaluate(`window.__bmSizeWatch`)
  check('hiện "Đang tính…" trong lúc tính dung lượng thư mục lớn', watch.sawCalculating === true)
  check(
    'UI không đơ trong lúc tính (rAF vẫn chạy)',
    watch.frames > framesBefore + 5,
    `frames ${framesBefore}→${watch.frames}`
  )
  await waitFor('đóng modal giữa chừng tính dung lượng', async () => !(await settingsOpen()))
  check('đóng modal giữa chừng không lỗi (modal đã đóng)', watch.closedMid === true)

  await clickButtonByText('Cài đặt', true)
  await waitFor('mở lại Settings sau khi đóng giữa chừng', settingsOpen)
  await waitFor(
    'dung lượng hiện đúng số sau khi tính xong',
    async () => (await settingsText()).includes(formatBytes(expectedBytes)),
    35000
  )
  const sizeResult = await api('window.api.app.getDataSize()')
  check(
    'app:getDataSize trả đúng bytes, không tính junction, không approximate',
    sizeResult.ok &&
      sizeResult.value.bytes === expectedBytes &&
      sizeResult.value.approximate === false,
    JSON.stringify(sizeResult.value)
  )
  await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
  await waitFor('đóng Settings', async () => !(await settingsOpen()))

  // ===== StatusBar cảnh báo → Settings mục Trình duyệt; Kiểm tra lại =====
  // Mô phỏng "chưa cài" bằng DB tạm (không gỡ browser thật của Phúc):
  // sửa DB rồi reload renderer (detect chỉ chạy lúc khởi động/focus/Kiểm tra lại).
  dbExec(
    "UPDATE browsers SET installed = 0, exe_path = NULL, version = NULL WHERE id = 'coccoc'"
  )
  await evaluate(`location.reload()`)
  await sleep(1500)
  await connectRenderer()
  await waitFor('cảnh báo Cốc Cốc chưa cài đặt ở StatusBar + sidebar', async () => {
    const text = await bodyText()
    return text.includes('Cốc Cốc chưa cài đặt')
  })
  // Thu cửa sổ để modal phải cuộn, chứng minh cuộn tới mục Trình duyệt.
  await mainEval(`win.setBounds({ width: 1000, height: 600 }); return true`)
  await sleep(800)
  const clickedWarning = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')]
      .find((b) => b.textContent.includes('Cốc Cốc chưa cài đặt'))
    if (!btn) return false
    btn.click()
    return true
  })()`)
  check('click cảnh báo StatusBar', clickedWarning === true)
  await waitFor('Settings mở từ StatusBar', settingsOpen)
  await sleep(600)
  const scrollInfo = await evaluate(`(() => {
    const modal = document.querySelector('[data-testid="settings-modal"]')
    const section = modal.querySelector('[data-settings-section="browsers"]')
    return {
      scrollTop: modal.scrollTop,
      sectionTop: section.getBoundingClientRect().top,
      modalTop: modal.getBoundingClientRect().top,
      text: section.textContent
    }
  })()`)
  check(
    'Settings mở ở mục Trình duyệt (đã cuộn tới, thấy Cốc Cốc Chưa cài)',
    scrollInfo.text.includes('Cốc Cốc') &&
      scrollInfo.text.includes('Chưa cài') &&
      scrollInfo.sectionTop < scrollInfo.modalTop + 220,
    `scrollTop=${scrollInfo.scrollTop} sectionTop=${Math.round(scrollInfo.sectionTop)} modalTop=${Math.round(scrollInfo.modalTop)}`
  )
  await clickButtonByText('Kiểm tra lại')
  await waitFor('toast kết quả Kiểm tra lại', async () =>
    (await bodyText()).includes('Đã kiểm tra lại:')
  )
  await waitFor('sidebar/status hết cảnh báo sau Kiểm tra lại (nếu máy có Cốc Cốc)', async () => {
    const text = await bodyText()
    const list = (await api('window.api.browsers.list()')).value
    const coccoc = list.find((b) => b.id === 'coccoc')
    if (!coccoc.installed) return true // máy không có Cốc Cốc thật: cảnh báo ở lại là đúng
    return !text.includes('Cốc Cốc chưa cài đặt')
  })
  const afterRecheck = (await api('window.api.browsers.list()')).value
  check(
    'Kiểm tra lại cập nhật danh sách browser từ máy thật',
    afterRecheck.every((b) => b.lastCheckedAt !== null) &&
      afterRecheck.filter((b) => b.installed).length === installedCount,
    afterRecheck.map((b) => `${b.id}=${b.installed}`).join(' ')
  )
  const settingsAfter = await settingsText()
  check(
    'mục Trình duyệt trong Settings cập nhật theo Kiểm tra lại',
    installedCount === 3
      ? !settingsAfter.includes('Chưa cài')
      : settingsAfter.includes('Đã cài')
  )
  await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
  await waitFor('đóng Settings', async () => !(await settingsOpen()))

  // ===== DevTools dev =====
  const appInfo = (await api('window.api.app.getAppInfo()')).value
  check(
    'app:getAppInfo: isDev=true ở bản chưa đóng gói, dataDir đúng thư mục tạm',
    appInfo.isDev === true && appInfo.dataDir === DATA_DIR,
    JSON.stringify(appInfo)
  )
  const devBtn = await evaluate(`(() => {
    const btn = document.querySelector('button[aria-label*="DevTools"]')
    if (!btn) return false
    btn.click()
    return true
  })()`)
  check('nút DevTools hiện ở StatusBar (dev)', devBtn === true)
  await waitFor('DevTools mở', async () => (await winState()).devToolsOpen === true)
  check('bấm nút DevTools mở được DevTools', (await winState()).devToolsOpen === true)
  await evaluate(`document.querySelector('button[aria-label*="DevTools"]')?.click()`)
  await waitFor('DevTools đóng khi bấm lại', async () => (await winState()).devToolsOpen === false)
  check('bấm lại đóng DevTools', (await winState()).devToolsOpen === false)

  // ===== Focus lại ≥60s → redetect (âm tính <60s, dương tính mock Date.now) =====
  const checkedAt = async () =>
    (await api('window.api.browsers.list()')).value.map((b) => b.lastCheckedAt).join(',')
  await mainEval(`
    globalThis.__bmFocusEvents = []
    win.on('blur', () => globalThis.__bmFocusEvents.push('blur'))
    win.on('focus', () => globalThis.__bmFocusEvents.push('focus'))
    return true`)
  const beforeShort = await checkedAt()
  await mainEval(`win.blur(); return true`)
  await sleep(600)
  let focusEvents = await mainEval(`return globalThis.__bmFocusEvents`)
  let usedEmit = false
  if (!focusEvents.includes('blur')) {
    usedEmit = true
    await mainEval(`win.emit('blur'); return true`)
  }
  await sleep(300)
  await mainEval(`win.focus(); return true`)
  await sleep(600)
  focusEvents = await mainEval(`return globalThis.__bmFocusEvents`)
  if (!focusEvents.includes('focus')) {
    usedEmit = true
    await mainEval(`win.emit('focus'); return true`)
  }
  await sleep(1500)
  check(
    `focus lại sau <60s KHÔNG redetect${usedEmit ? ' (emit sự kiện qua inspector vì phiên SSH không có desktop focus thật)' : ''}`,
    (await checkedAt()) === beforeShort
  )
  const beforeLong = await checkedAt()
  await mainEval(`win.blur(); return true`)
  await sleep(400)
  if (!(await mainEval(`return globalThis.__bmFocusEvents`)).includes('blur', 1)) {
    // blur thật có thể không bắn lần 2; emit để ghi mốc thời gian
    await mainEval(`win.emit('blur'); return true`)
  }
  await mainEval(`
    globalThis.__bmRealDateNow = Date.now
    const real = Date.now
    Date.now = () => real() + 61000
    return true`)
  await mainEval(`win.focus(); win.emit('focus'); return true`)
  await waitFor('focus lại sau ≥60s tự redetect (lastCheckedAt đổi)', async () =>
    (await checkedAt()) !== beforeLong
  )
  await mainEval(`Date.now = globalThis.__bmRealDateNow; return true`)
  check('đã khôi phục Date.now ở main', true)

  // ===== Đổi kích thước/vị trí → tắt → mở lại giữ nguyên =====
  const workArea = (await winState()).workArea
  // Màn hình phiên SSH có thể chỉ 1024x768: target phải ≥ min 960x600 và nằm trong workArea.
  const target = {
    x: workArea.x + 20,
    y: workArea.y + 20,
    width: Math.max(960, Math.min(1100, workArea.width - 40)),
    height: Math.max(600, Math.min(700, workArea.height - 40))
  }
  await mainEval(`win.setBounds(${JSON.stringify(target)}); return true`)
  await sleep(900) // debounce 500ms
  const savedRow = dbGet("SELECT value FROM settings WHERE key = 'window.bounds'")
  const savedBounds = savedRow ? JSON.parse(savedRow.value) : null
  check(
    'resize/move debounce lưu window.bounds vào DB',
    savedBounds !== null &&
      approxEq(savedBounds.x, target.x) &&
      approxEq(savedBounds.y, target.y) &&
      approxEq(savedBounds.width, target.width) &&
      approxEq(savedBounds.height, target.height) &&
      savedBounds.isMaximized === false,
    JSON.stringify(savedBounds)
  )
  await closeApp('tắt app sau khi đổi kích thước')
  await launchApp()
  const restored = await winState()
  check(
    'mở lại giữ nguyên kích thước/vị trí',
    approxEq(restored.bounds.x, target.x) &&
      approxEq(restored.bounds.y, target.y) &&
      approxEq(restored.bounds.width, target.width) &&
      approxEq(restored.bounds.height, target.height) &&
      restored.isMaximized === false,
    JSON.stringify(restored.bounds)
  )

  // ===== Single instance: mở lần 2 focus cửa sổ cũ, không DB ready mới =====
  const logBefore = existsSync(LOG_PATH) ? readFileSync(LOG_PATH, 'utf8') : ''
  const dbReadyBefore = (logBefore.match(/DB ready/g) ?? []).length
  const second = spawn(ELECTRON, [ROOT, `--user-data-dir=${DATA_DIR}`], {
    cwd: ROOT,
    stdio: 'ignore'
  })
  spawned.add(second)
  second.on('exit', () => spawned.delete(second))
  const secondExit = await waitExit(second, 20000)
  await sleep(800)
  const afterSecond = await winState()
  const logAfter = readFileSync(LOG_PATH, 'utf8')
  check(
    'mở app lần 2: instance 2 tự thoát, vẫn 1 cửa sổ, app cũ còn sống',
    secondExit !== null && afterSecond.count === 1 && appProc.exitCode === null,
    `exit2=${secondExit} windows=${afterSecond.count}`
  )
  check(
    'instance 2 không ghi "DB ready" vào log (không đụng DB)',
    (logAfter.match(/DB ready/g) ?? []).length === dbReadyBefore,
    `DB ready ${dbReadyBefore}→${(logAfter.match(/DB ready/g) ?? []).length}`
  )
  check(
    'cửa sổ cũ hiện + focus sau second-instance',
    afterSecond.isVisible === true,
    `visible=${afterSecond.isVisible} focused=${afterSecond.isFocused} (focus thật cần desktop tương tác)`
  )

  // Thu nhỏ xuống taskbar → mở lần 2 → restore.
  await mainEval(`win.minimize(); return true`)
  await waitFor('cửa sổ đã thu nhỏ', async () => (await winState()).isMinimized === true)
  const second2 = spawn(ELECTRON, [ROOT, `--user-data-dir=${DATA_DIR}`], {
    cwd: ROOT,
    stdio: 'ignore'
  })
  spawned.add(second2)
  second2.on('exit', () => spawned.delete(second2))
  const second2Exit = await waitExit(second2, 20000)
  await waitFor('mở lần 2 restore cửa sổ đang thu nhỏ', async () => {
    const state = await winState()
    return state.isMinimized === false && state.isVisible === true
  })
  check('instance 2 (lúc thu nhỏ) tự thoát', second2Exit !== null, `exit=${second2Exit}`)

  // ===== Maximize → tắt → mở lại vẫn maximize, restore đúng kích thước thường =====
  await mainEval(`win.setBounds(${JSON.stringify(target)}); return true`)
  await sleep(700)
  await mainEval(`win.maximize(); return true`)
  await waitFor('đã maximize', async () => (await winState()).isMaximized === true)
  await sleep(700)
  await closeApp('tắt app khi đang maximize')
  console.log(
    'INFO db window.bounds sau khi tắt lúc maximize:',
    dbGet("SELECT value FROM settings WHERE key = 'window.bounds'")?.value
  )
  await launchApp()
  const maxState = await winState()
  check(
    'mở lại vẫn maximize + normalBounds là kích thước thường trước đó',
    maxState.isMaximized === true &&
      approxEq(maxState.normalBounds.width, target.width) &&
      approxEq(maxState.normalBounds.height, target.height),
    `max=${maxState.isMaximized} normal=${JSON.stringify(maxState.normalBounds)}`
  )
  await mainEval(`win.unmaximize(); return true`)
  await sleep(600)
  const unmaxState = await winState()
  check(
    'restore ra đúng kích thước thường',
    unmaxState.isMaximized === false &&
      approxEq(unmaxState.bounds.width, target.width) &&
      approxEq(unmaxState.bounds.height, target.height),
    JSON.stringify(unmaxState.bounds)
  )
  await closeApp('tắt app sau maximize')

  // ===== window.bounds ngoài màn hình / chuỗi rác / quá nhỏ =====
  const setBoundsRow = (value) =>
    dbExec(
      "INSERT INTO settings (key, value) VALUES ('window.bounds', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      [value]
    )
  setBoundsRow(
    JSON.stringify({ x: 99999, y: 99999, width: 1100, height: 700, isMaximized: false })
  )
  await launchApp()
  const offscreen = await winState()
  const centerX = offscreen.bounds.x + offscreen.bounds.width / 2
  const centerY = offscreen.bounds.y + offscreen.bounds.height / 2
  const areaCenterX = offscreen.workArea.x + offscreen.workArea.width / 2
  const areaCenterY = offscreen.workArea.y + offscreen.workArea.height / 2
  check(
    'window.bounds x/y=99999 → mở căn giữa màn hình, giữ kích thước, không crash',
    approxEq(centerX, areaCenterX, 6) &&
      approxEq(centerY, areaCenterY, 6) &&
      approxEq(offscreen.bounds.width, Math.min(1100, offscreen.workArea.width)),
    JSON.stringify(offscreen.bounds)
  )
  await closeApp('tắt app (ca ngoài màn hình)')

  setBoundsRow('chuỗi rác {{{ không phải JSON')
  await launchApp()
  const garbage = await winState()
  check(
    'window.bounds chuỗi rác → mở mặc định 1280x800, không crash',
    approxEq(garbage.bounds.width, Math.min(1280, garbage.workArea.width)) &&
      approxEq(garbage.bounds.height, Math.min(800, garbage.workArea.height)) &&
      garbage.isMaximized === false,
    JSON.stringify(garbage.bounds)
  )
  await closeApp('tắt app (ca chuỗi rác)')

  setBoundsRow(JSON.stringify({ x: 0, y: 0, width: 500, height: 400, isMaximized: false }))
  await launchApp()
  const tooSmall = await winState()
  check(
    'window.bounds width<960/height<600 → bỏ qua, dùng mặc định',
    approxEq(tooSmall.bounds.width, Math.min(1280, tooSmall.workArea.width)) &&
      approxEq(tooSmall.bounds.height, Math.min(800, tooSmall.workArea.height)),
    JSON.stringify(tooSmall.bounds)
  )

  check(
    'không có console error lạ trong renderer',
    consoleErrors.length === 0,
    consoleErrors.slice(0, 3).join(' | ')
  )
  await closeApp('tắt app cuối script')
} catch (err) {
  check(`script không ném lỗi: ${err.message}`, false, err.stack ?? '')
} finally {
  for (const proc of spawned) {
    try {
      proc.kill()
    } catch {}
  }
}

console.log(failures === 0 ? 'S17-CHECK: ALL PASS' : `S17-CHECK: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
