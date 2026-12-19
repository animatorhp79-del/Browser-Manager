// Script kiểm tra tạm S18 (không đưa vào build): lái app build thật qua CDP
// với --user-data-dir tạm, không đụng DB/profile thật. Cần `npm.cmd run build`.
// Chạy qua s18-run.ps1, hoặc: node scripts/dev/s18-check.mjs <dataDir> [full|boundary] [shotDir]
// - full: 0/1/100 profile, phím tắt, Esc modal chồng, skeleton, reduced-motion
//   giả lập qua CDP (không đổi setting Windows), dark/light + screenshot,
//   icon-only label, text dài, logRendererError validate/che secret, hiệu năng
//   cuộn + gõ tìm kiếm 100 profile, xoá sạch profile test qua API.
// - boundary: chỉ chạy trên bản build TẠM có component ném lỗi (xem PROGRESS
//   S18): thấy màn hình "Đã xảy ra lỗi" + nút Tải lại + log ghi, bấm Tải lại
//   thì tải lại thật (lỗi tạm vẫn còn nên boundary hiện lại, log thêm dòng).
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe')
const DATA_DIR = process.argv[2]
const MODE = process.argv[3] ?? 'full'
const SHOT_DIR = process.argv[4] ?? null
if (!DATA_DIR) throw new Error('Thiếu thư mục dữ liệu tạm')
const CDP_PORT = 9392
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
    await sleep(150)
  }
  check(`chờ: ${name}`, false)
  return false
}

const spawned = new Set()
let appProc = null
function spawnApp() {
  const proc = spawn(
    ELECTRON,
    [ROOT, `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${DATA_DIR}`],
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

let ws
let send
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
    catch (e) { return { ok: false, code: e?.code ?? null, message: String(e?.message ?? e) } }
  })()`)
async function pressKey(key, code, vk, modifiers = 0) {
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key,
    code,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
    modifiers
  })
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key,
    code,
    windowsVirtualKeyCode: vk,
    modifiers
  })
}
const CTRL = 2
const pressCtrl = (letter) =>
  pressKey(letter, `Key${letter.toUpperCase()}`, letter.toUpperCase().charCodeAt(0), CTRL)
const pressEscape = () => pressKey('Escape', 'Escape', 27)
const pressEnter = () => pressKey('Enter', 'Enter', 13)
const bodyText = () => evaluate(`document.body.textContent`)
const cardCount = () => evaluate(`document.querySelectorAll('[data-testid="profile-card"]').length`)
const modalOpen = (testid) => evaluate(`!!document.querySelector('[data-testid="${testid}"]')`)
async function screenshot(file) {
  if (!SHOT_DIR) return
  mkdirSync(SHOT_DIR, { recursive: true })
  const res = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(SHOT_DIR, file), Buffer.from(res.result.data, 'base64'))
  console.log(`INFO screenshot ${file}`)
}
const readLog = () => (existsSync(LOG_PATH) ? readFileSync(LOG_PATH, 'utf8') : '')

async function launchApp() {
  appProc = spawnApp()
  await connectRenderer()
  await waitFor('renderer + api sẵn sàng', async () => {
    const r = await api('window.api.app.getVersion()')
    return r.ok && typeof r.value === 'string'
  })
}
async function closeApp(name) {
  // Hẹn đóng rồi ngắt CDP trước: đóng khi CDP còn nối thì khoảng 1/9 lần process Electron
  // kẹt lúc thoát (đo ở review S18, app không bật debug không bị).
  await evaluate(`setTimeout(() => window.api.window.close(), 300); 'sent'`).catch(() => {})
  try {
    ws?.close()
  } catch {}
  const code = await waitExit(appProc, 20000)
  check(`${name}: app thoát hẳn`, code !== null, `exit=${code}`)
  await sleep(500)
}

try {
  await launchApp()

  if (MODE === 'boundary') {
    // Bản build tạm ném lỗi khi render: ErrorBoundary phải bắt được.
    await waitFor('màn hình Đã xảy ra lỗi', async () =>
      (await bodyText()).includes('Đã xảy ra lỗi')
    )
    const info = await evaluate(`(() => ({
      text: document.body.textContent,
      reload: [...document.querySelectorAll('button')].some(
        (b) => b.textContent.trim() === 'Tải lại'
      )
    }))()`)
    check('boundary: có tiêu đề Đã xảy ra lỗi + nút Tải lại', info.reload, info.text.slice(0, 120))
    await waitFor('log có ghi lỗi render tạm', async () =>
      readLog().includes('S18-TEMP-RENDER-ERROR')
    )
    const before = readLog().split('S18-TEMP-RENDER-ERROR').length - 1
    check('boundary: log ghi lỗi qua app:logRendererError', before >= 1, `số lần=${before}`)
    await screenshot('s18-error-boundary.png')
    await evaluate(
      `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Tải lại').click()`
    )
    await waitFor('sau Tải lại boundary hiện lại (lỗi tạm còn) + log thêm dòng', async () => {
      const text = await bodyText().catch(() => '')
      const count = readLog().split('S18-TEMP-RENDER-ERROR').length - 1
      return text.includes('Đã xảy ra lỗi') && count > before
    })
    check('boundary: nút Tải lại tải lại trang thật', true)
    await closeApp('tắt app boundary')
  } else {
    // ===== 0 profile: empty state + không còn nút/hook dev S08 =====
    await waitFor('empty state 0 profile', async () =>
      (await bodyText()).includes('Chưa có profile nào')
    )
    check('0 profile: empty state + 0 card', (await cardCount()) === 0)
    const devGone = await evaluate(`(() => ({
      hook: typeof window.__bmDev,
      text: document.body.textContent.includes('Test S08')
    }))()`)
    check('đã xoá nút test S08 + hook __bmDev', devGone.hook === 'undefined' && !devGone.text)

    // ===== Skeleton lần tải đầu: ghi lại DOM trong lúc reload =====
    // Không trì hoãn được window.api (contextBridge đóng băng object), nhưng
    // lần render đầu luôn là skeleton (loading=true, chưa có dữ liệu) trước
    // khi IPC trả về: script tiêm vào trang mới poll 5ms/lần và ghi số
    // .animate-pulse lớn nhất + sidebar aria-busy từng thấy.
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        window.__bmSkeletonSeen = { pulse: 0, sidebarBusy: false }
        const timer = setInterval(() => {
          try {
            const pulse = document.querySelectorAll('.animate-pulse').length
            if (pulse > window.__bmSkeletonSeen.pulse) window.__bmSkeletonSeen.pulse = pulse
            if (document.querySelector('aside [aria-busy="true"]')) {
              window.__bmSkeletonSeen.sidebarBusy = true
            }
          } catch {}
        }, 5)
        setTimeout(() => clearInterval(timer), 10000)
      })()`
    })
    await evaluate(`location.reload(); 'reloading'`)
    await waitFor('tải xong sau skeleton', async () =>
      (await bodyText()).includes('Chưa có profile nào')
    )
    await sleep(300)
    const skeleton = await evaluate(`window.__bmSkeletonSeen ?? null`)
    check(
      'skeleton grid + sidebar count khi tải lần đầu (ghi lại lúc reload)',
      skeleton !== null && skeleton.pulse >= 6 && skeleton.sidebarBusy,
      JSON.stringify(skeleton)
    )

    // ===== Phím tắt + gợi ý title =====
    const titles = await evaluate(`(() => ({
      create: [...document.querySelectorAll('button')].find(
        (b) => b.textContent.trim() === 'Tạo profile'
      )?.title,
      search: document.querySelector('[data-testid="profile-search"]')?.title,
      proxy: [...document.querySelectorAll('aside button')].find((b) =>
        b.textContent.includes('Quản lý proxy')
      )?.title
    }))()`)
    check(
      'gợi ý phím tắt trong title nút Tạo profile / ô tìm / Quản lý proxy',
      titles.create === 'Tạo profile (Ctrl+N)' &&
        titles.search === 'Tìm profile (Ctrl+F)' &&
        titles.proxy === 'Quản lý proxy (Ctrl+P)',
      JSON.stringify(titles)
    )
    await pressCtrl('f')
    await sleep(200)
    check(
      'Ctrl+F focus ô tìm kiếm',
      await evaluate(
        `document.activeElement === document.querySelector('[data-testid="profile-search"]')`
      )
    )
    await pressCtrl('p')
    await waitFor('Ctrl+P mở quản lý proxy', () => modalOpen('proxy-manager-modal'))
    check('Ctrl+P mở quản lý proxy', true)
    await pressEscape()
    await waitFor('Esc đóng quản lý proxy', async () => !(await modalOpen('proxy-manager-modal')))
    check('Esc đóng modal proxy', true)
    await sleep(400)

    // ===== Ctrl+N tạo profile đầu tiên bằng Enter submit form =====
    await pressCtrl('n')
    await waitFor('Ctrl+N mở tạo profile', () => modalOpen('profile-modal'))
    check('Ctrl+N mở tạo profile', true)
    await sleep(400)
    // Enter khi tên trống: submit bị validate chặn, modal còn mở + lỗi dưới field.
    await pressEnter()
    await sleep(300)
    const enterEmpty = await evaluate(`(() => ({
      open: !!document.querySelector('[data-testid="profile-modal"]'),
      text: document.querySelector('[data-testid="profile-modal"]')?.textContent ?? ''
    }))()`)
    check(
      'Enter submit form: tên trống báo lỗi, modal giữ nguyên',
      enterEmpty.open && enterEmpty.text.includes('Tên profile không được để trống')
    )
    await evaluate(`(() => {
      const input = document.querySelector('[data-testid="profile-modal"] input')
      input.focus()
      return true
    })()`)
    await send('Input.insertText', { text: 'Profile kiểm tra 001' })
    await pressEnter()
    await waitFor('Enter tạo xong profile 1', async () => (await cardCount()) === 1)
    check('1 profile: Enter submit tạo profile, grid có 1 card', true)
    await sleep(500)

    // ===== Tạo thêm 99 qua API → 100 profile =====
    const createStart = Date.now()
    const created = await api(`(async () => {
      let n = 0
      for (let i = 2; i <= 100; i++) {
        await window.api.profiles.create({
          name: 'Profile kiểm tra ' + String(i).padStart(3, '0'),
          browserId: ['chrome', 'edge', 'coccoc'][i % 3],
          proxyId: null,
          notes: 'Ghi chú kiểm tra số ' + i,
          incognitoDefault: false,
          blockLocationDefault: false
        })
        n++
      }
      return n
    })()`)
    check(
      'tạo thêm 99 profile qua API',
      created.ok && created.value === 99,
      `${Date.now() - createStart}ms`
    )
    await evaluate(`location.reload(); 'reloading'`)
    await waitFor('100 card sau reload', async () => (await cardCount()) === 100, 30000)
    const sidebar100 = await evaluate(`(() => {
      const aside = document.querySelector('aside')
      return aside?.textContent ?? ''
    })()`)
    check('100 profile: grid 100 card + sidebar đếm 100', sidebar100.includes('100'))
    await sleep(800)
    await screenshot('s18-dark-100.png')

    // ===== Hiệu năng cuộn 100 card (đo frame gap bằng rAF) =====
    const scrollPerf = await evaluate(`(async () => {
      const scroller = [...document.querySelectorAll('div')].find(
        (d) => d.scrollHeight > d.clientHeight + 200 && d.querySelector('[data-testid="profile-card"]')
      )
      if (!scroller) return null
      const gaps = []
      let last = performance.now()
      let running = true
      const loop = (t) => {
        gaps.push(t - last)
        last = t
        if (running) requestAnimationFrame(loop)
      }
      requestAnimationFrame(loop)
      const max = scroller.scrollHeight - scroller.clientHeight
      const start = performance.now()
      for (let i = 1; i <= 40; i++) {
        scroller.scrollTop = (max * i) / 40
        await new Promise((r) => setTimeout(r, 25))
      }
      for (let i = 39; i >= 0; i--) {
        scroller.scrollTop = (max * i) / 40
        await new Promise((r) => setTimeout(r, 25))
      }
      running = false
      const frames = gaps.slice(2)
      return {
        ms: Math.round(performance.now() - start),
        frames: frames.length,
        maxGap: Math.round(Math.max(...frames)),
        avgGap: Math.round((frames.reduce((a, b) => a + b, 0) / frames.length) * 10) / 10,
        scrollHeight: scroller.scrollHeight
      }
    })()`)
    check(
      '100 profile: cuộn xuống/lên mượt (max frame gap < 100ms)',
      scrollPerf !== null && scrollPerf.maxGap < 100,
      JSON.stringify(scrollPerf)
    )

    // ===== Gõ tìm kiếm liên tục 100 profile =====
    await pressCtrl('f')
    await sleep(200)
    await evaluate(`(() => {
      window.__bmFrames = []
      window.__bmLast = performance.now()
      window.__bmRunning = true
      const loop = (t) => {
        window.__bmFrames.push(t - window.__bmLast)
        window.__bmLast = t
        if (window.__bmRunning) requestAnimationFrame(loop)
      }
      requestAnimationFrame(loop)
      return true
    })()`)
    const typeStart = Date.now()
    for (const ch of 'kiem tra 09') {
      await send('Input.insertText', { text: ch })
      await sleep(60)
    }
    await waitFor('lọc còn 10 profile (090-099 + 009? kiểm tra 09)', async () => {
      const n = await cardCount()
      return n > 0 && n < 100
    })
    const searchPerf = await evaluate(`(() => {
      window.__bmRunning = false
      const frames = window.__bmFrames.slice(2)
      return {
        cards: document.querySelectorAll('[data-testid="profile-card"]').length,
        header: document.querySelector('h1')?.parentElement?.textContent ?? '',
        maxGap: frames.length ? Math.round(Math.max(...frames)) : null,
        frames: frames.length
      }
    })()`)
    check(
      '100 profile: gõ tìm kiếm liên tục không khựng (max frame gap < 100ms)',
      searchPerf.maxGap !== null && searchPerf.maxGap < 100 && searchPerf.cards < 100,
      `${JSON.stringify(searchPerf)} gõ+chờ=${Date.now() - typeStart}ms`
    )
    // Xoá tìm kiếm về 100.
    await evaluate(`(() => {
      const input = document.querySelector('[data-testid="profile-search"]')
      input.focus()
      input.select()
      return true
    })()`)
    await pressKey('Backspace', 'Backspace', 8)
    await waitFor('xoá tìm kiếm về 100 card', async () => (await cardCount()) === 100)
    check('xoá từ khoá: về đủ 100 card', true)

    // ===== Text dài: tên 80 ký tự truncate + title =====
    const longName = 'Profile tên rất dài '.repeat(4).trim().slice(0, 80)
    const longCreated = await api(
      `window.api.profiles.create({ name: ${JSON.stringify(longName)}, browserId: 'chrome', proxyId: null, notes: ${JSON.stringify('Ghi chú dài '.repeat(30).slice(0, 500))}, incognitoDefault: false, blockLocationDefault: false })`
    )
    check('tạo profile tên dài 80 ký tự', longCreated.ok)
    await evaluate(`location.reload(); 'reloading'`)
    await waitFor('101 card', async () => (await cardCount()) === 101, 30000)
    const longInfo = await evaluate(`(() => {
      const h = [...document.querySelectorAll('[data-testid="profile-card"] h3')].find(
        (x) => x.title.length >= 79
      )
      if (!h) return null
      return {
        titleLen: h.title.length,
        truncated: h.scrollWidth > h.clientWidth,
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth
      }
    })()`)
    check(
      'text dài: tên card truncate + title đầy đủ, không tràn ngang',
      longInfo !== null && longInfo.truncated && !longInfo.overflowX,
      JSON.stringify(longInfo)
    )
    if (longCreated.ok) {
      const del = await api(`window.api.profiles.delete(${JSON.stringify(longCreated.value.id)})`)
      check('xoá profile tên dài sau kiểm tra', del.ok)
      await evaluate(`location.reload(); 'reloading'`)
      await waitFor('về 100 card', async () => (await cardCount()) === 100, 30000)
    }

    // ===== Icon-only button đều có label/title =====
    const iconOnly = await evaluate(`(() => {
      const bad = [...document.querySelectorAll('button')].filter((b) => {
        const text = b.textContent.trim()
        return text === '' && !b.getAttribute('aria-label') && !b.title
      })
      return bad.map((b) => b.outerHTML.slice(0, 120))
    })()`)
    check('icon-only button đều có aria-label/title', iconOnly.length === 0, iconOnly.join(' | '))

    // ===== Modal chồng: Ctrl+F/N/P khi modal mở + Esc chỉ đóng trên cùng =====
    await pressCtrl('n')
    await waitFor('mở profile modal', () => modalOpen('profile-modal'))
    await sleep(500)
    const focusBefore = await evaluate(
      `document.activeElement?.tagName + ':' + (document.activeElement?.getAttribute('placeholder') ?? '')`
    )
    await pressCtrl('f')
    await sleep(250)
    const focusAfterCtrlF = await evaluate(`(() => ({
      inModal: !!document.activeElement?.closest('[data-testid="profile-modal"]'),
      isSearch: document.activeElement === document.querySelector('[data-testid="profile-search"]')
    }))()`)
    check(
      'Ctrl+F khi modal mở: focus không nhảy ra sau modal',
      focusAfterCtrlF.inModal && !focusAfterCtrlF.isSearch,
      `trước=${focusBefore} sau=${JSON.stringify(focusAfterCtrlF)}`
    )
    await pressCtrl('p')
    await sleep(400)
    check(
      'Ctrl+P khi modal mở: không chồng thêm quản lý proxy',
      !(await modalOpen('proxy-manager-modal')) && (await modalOpen('profile-modal'))
    )
    await pressCtrl('n')
    await sleep(300)
    check(
      'Ctrl+N khi modal mở: vẫn đúng 1 profile modal',
      (await evaluate(`document.querySelectorAll('[data-testid="profile-modal"]').length`)) === 1
    )
    // Mở proxy manager chồng lên bằng nút trong form.
    await evaluate(`(() => {
      const b = [...document.querySelectorAll('[data-testid="profile-modal"] button')].find(
        (x) => x.textContent.includes('Thêm proxy mới')
      )
      b?.click()
      return !!b
    })()`)
    await waitFor('proxy manager chồng lên profile modal', () => modalOpen('proxy-manager-modal'))
    await sleep(500)
    await screenshot('s18-dark-modal-stack.png')
    await pressEscape()
    await sleep(600)
    check(
      'Esc 2 modal chồng: chỉ đóng modal trên (proxy), profile modal còn',
      !(await modalOpen('proxy-manager-modal')) && (await modalOpen('profile-modal'))
    )
    await pressEscape()
    await sleep(600)
    check('Esc lần 2: đóng nốt profile modal', !(await modalOpen('profile-modal')))

    // ===== Reduced motion giả lập qua CDP (không đổi setting Windows) =====
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
    })
    await sleep(200)
    const reduced = await evaluate(`(() => {
      const probe = document.createElement('span')
      probe.style.animation = 'ping-slow 1.5s cubic-bezier(0,0,0.2,1) infinite'
      probe.className = 'animate-pulse'
      document.body.appendChild(probe)
      const cs = getComputedStyle(probe)
      const result = {
        matches: matchMedia('(prefers-reduced-motion: reduce)').matches,
        animationName: cs.animationName,
        transitionDuration: cs.transitionDuration
      }
      probe.remove()
      return result
    })()`)
    check(
      'reduced-motion: matchMedia reduce + ping/pulse tắt (animation none)',
      reduced.matches && reduced.animationName === 'none',
      JSON.stringify(reduced)
    )
    await pressCtrl('n')
    await sleep(60)
    const modalTransform = await evaluate(`(() => {
      const m = document.querySelector('[data-testid="profile-modal"]')
      return m ? getComputedStyle(m).transform : null
    })()`)
    check(
      'reduced-motion: modal mở không còn transform scale (MotionConfig)',
      modalTransform === 'none' || modalTransform === 'matrix(1, 0, 0, 1, 0, 0)',
      `transform=${modalTransform}`
    )
    await sleep(500)
    await pressEscape()
    await sleep(500)
    await send('Emulation.setEmulatedMedia', { features: [] })
    await sleep(200)
    check(
      'tắt giả lập reduced-motion: matchMedia về bình thường',
      await evaluate(`!matchMedia('(prefers-reduced-motion: reduce)').matches`)
    )

    // ===== Dark + light =====
    const darkInfo = await evaluate(`(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      bg: getComputedStyle(document.body).backgroundColor
    }))()`)
    check('dark theme mặc định', darkInfo.theme === null, JSON.stringify(darkInfo))
    await evaluate(`(() => {
      const b = [...document.querySelectorAll('aside button')].find((x) =>
        x.getAttribute('aria-label')?.includes('Chuyển đổi giao diện')
      )
      b?.click()
      return !!b
    })()`)
    await waitFor('light theme', async () =>
      evaluate(`document.documentElement.getAttribute('data-theme') === 'light'`)
    )
    await sleep(600)
    const lightInfo = await evaluate(`(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      bg: getComputedStyle(document.body).backgroundColor
    }))()`)
    check(
      'light theme: data-theme=light, nền sáng khác dark',
      lightInfo.theme === 'light' && lightInfo.bg !== darkInfo.bg,
      JSON.stringify(lightInfo)
    )
    await screenshot('s18-light-100.png')
    // Mở Settings ở light để nhìn modal sáng.
    await evaluate(`(() => {
      const b = [...document.querySelectorAll('aside button')].find(
        (x) => x.textContent.trim() === 'Cài đặt'
      )
      b?.click()
      return !!b
    })()`)
    await waitFor('settings mở (light)', () => modalOpen('settings-modal'))
    await sleep(800)
    await screenshot('s18-light-settings.png')
    const settingsMono = await evaluate(`(() => {
      const ps = [...document.querySelectorAll('[data-testid="settings-modal"] p')]
      return ps
        .filter((p) => p.className.includes('font-mono'))
        .map((p) => p.className.includes('select-text'))
    })()`)
    check(
      'Settings: mọi chữ mono (exe/dataDir/version) đều select-text',
      settingsMono.length >= 3 && settingsMono.every(Boolean),
      JSON.stringify(settingsMono)
    )
    await pressEscape()
    await sleep(500)
    // Trả về dark.
    await evaluate(`(() => {
      const b = [...document.querySelectorAll('aside button')].find((x) =>
        x.getAttribute('aria-label')?.includes('Chuyển đổi giao diện')
      )
      b?.click()
      return !!b
    })()`)
    await waitFor('về dark theme', async () =>
      evaluate(`document.documentElement.getAttribute('data-theme') === null`)
    )
    await sleep(400)

    // ===== logRendererError: validate + che secret =====
    const badReport = await api(`window.api.app.logRendererError({ message: 123 })`)
    check(
      'logRendererError message sai kiểu → VALIDATION_ERROR',
      !badReport.ok && badReport.code === 'VALIDATION_ERROR',
      JSON.stringify(badReport)
    )
    const extraReport = await api(
      `window.api.app.logRendererError({ message: 'x', password: 'S18-SECRET-EXTRA' })`
    )
    check(
      'logRendererError trường lạ → VALIDATION_ERROR (không nhận secret kèm theo)',
      !extraReport.ok && extraReport.code === 'VALIDATION_ERROR'
    )
    const secretReport = await api(
      `window.api.app.logRendererError({ message: 'Lỗi thử S18 http://user:S18-SECRET-URL@127.0.0.1:8080 password=S18-SECRET-PW', stack: 'Error: thử\\n at x (password: S18-SECRET-STACK)' })`
    )
    check('logRendererError hợp lệ ghi được', secretReport.ok)
    await sleep(300)
    const logText = readLog()
    check(
      'log không chứa secret (URL user:pass + password= đều bị che)',
      logText.includes('Lỗi thử S18') &&
        !logText.includes('S18-SECRET-URL') &&
        !logText.includes('S18-SECRET-PW') &&
        !logText.includes('S18-SECRET-STACK') &&
        !logText.includes('S18-SECRET-EXTRA')
    )

    // ===== Xoá sạch 100 profile qua API =====
    const deleteStart = Date.now()
    const deleted = await api(`(async () => {
      const list = await window.api.profiles.list()
      let n = 0
      for (const p of list) {
        await window.api.profiles.delete(p.id)
        n++
      }
      const after = await window.api.profiles.list()
      return { n, after: after.length }
    })()`)
    check(
      'xoá sạch profile test qua API, danh sách về 0',
      deleted.ok && deleted.value.after === 0,
      `${JSON.stringify(deleted.value)} ${Date.now() - deleteStart}ms`
    )
    await evaluate(`location.reload(); 'reloading'`)
    await waitFor('empty state sau khi xoá sạch', async () =>
      (await bodyText()).includes('Chưa có profile nào')
    )
    check('sau xoá sạch: empty state trở lại', (await cardCount()) === 0)

    check(
      'không có console error lạ trong renderer',
      consoleErrors.length === 0,
      consoleErrors.slice(0, 3).join(' | ')
    )
    await closeApp('tắt app cuối script')
  }
} catch (err) {
  check(`script không ném lỗi: ${err.message}`, false, err.stack ?? '')
} finally {
  for (const proc of spawned) {
    try {
      proc.kill()
    } catch {}
  }
}

console.log(failures === 0 ? `S18-CHECK ${MODE}: ALL PASS` : `S18-CHECK ${MODE}: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
