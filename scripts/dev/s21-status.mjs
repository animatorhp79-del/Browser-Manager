// Kiểm tra trạng thái đang mở của profile gốc (S21, không đưa vào build).
// Trình duyệt THẬT chạy với --user-data-dir = thư mục gốc GIẢ trong LOCALAPPDATA tạm mà app đọc,
// nên đi đúng đường của profile gốc mà không đụng dữ liệu thật. Trình duyệt cá nhân đang mở sẵn
// cũng được tính là "có cửa sổ" → ca "tắt hẳn" chỉ chấm với loại không có cửa sổ cá nhân nào.
// Cần `npm run build` trước. Chạy: node scripts/dev/s21-status.mjs [thư mục ảnh]
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const TMP = mkdtempSync(join(tmpdir(), 'bm s21 status '))
const SHOTS = process.argv[2] ?? null
// Đặt APP_EXE = exe đã đóng gói để thử đúng bản phát hành.
const APP_EXE = process.env.APP_EXE ?? null
const local = join(TMP, 'local')
const PORT = 9433
let failures = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail !== '' ? ` — ${detail}` : ''}`)
  if (!ok) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(fn, ms) {
  const start = Date.now()
  for (; Date.now() - start < ms; await sleep(150))
    if (await fn()) return ((Date.now() - start) / 1000).toFixed(1)
  return null
}
const PF = 'C:\\Program Files'
const B = {
  chrome: {
    exe: `${PF}\\Google\\Chrome\\Application\\chrome.exe`,
    name: 'chrome.exe',
    root: join(local, 'Google', 'Chrome', 'User Data')
  },
  edge: {
    exe: `${PF} (x86)\\Microsoft\\Edge\\Application\\msedge.exe`,
    name: 'msedge.exe',
    root: join(local, 'Microsoft', 'Edge', 'User Data')
  },
  coccoc: {
    exe: `${PF}\\CocCoc\\Browser\\Application\\browser.exe`,
    name: 'browser.exe',
    root: join(local, 'CocCoc', 'Browser', 'User Data')
  }
}
const env = Object.fromEntries(
  Object.entries(process.env).filter(([k]) => k.toUpperCase() !== '__COMPAT_LAYER')
)

async function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl)
  await new Promise((res, rej) => ((ws.onopen = res), (ws.onerror = rej)))
  let seq = 0
  const pending = new Map()
  ws.onmessage = (m) => {
    const data = JSON.parse(m.data)
    pending.get(data.id)?.(data.result)
    pending.delete(data.id)
  }
  const send = (method, params = {}) =>
    new Promise((res) => {
      pending.set(++seq, res)
      ws.send(JSON.stringify({ id: seq, method, params }))
    })
  return { ws, send }
}

// Trình duyệt cá nhân nào đang có cửa sổ (chỉ lấy tên process).
const personal = spawnSync(
  'powershell.exe',
  [
    '-NoProfile',
    '-Command',
    "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe' OR Name='msedge.exe' OR Name='browser.exe'\" | ? { $_.CommandLine -and $_.CommandLine -notmatch '--type=' -and $_.CommandLine -notmatch '--user-data-dir' -and (Get-Process -Id $_.ProcessId).MainWindowHandle -ne 0 } | % Name"
  ],
  { encoding: 'utf8', windowsHide: true }
).stdout
const isPersonalOpen = (id) => personal.includes(B[id].name)

const closeWindow = (pid, title) =>
  new Promise((res) =>
    spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        `Add-Type 'using System;using System.Text;using System.Runtime.InteropServices;public class W{delegate bool F(IntPtr h,IntPtr l);[DllImport("user32.dll")]static extern bool EnumWindows(F f,IntPtr l);[DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);[DllImport("user32.dll")]static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);public static void Go(uint pid,string t){EnumWindows((h,l)=>{uint p;GetWindowThreadProcessId(h,out p);var s=new StringBuilder(300);GetWindowText(h,s,300);if(p==pid&&IsWindowVisible(h)&&s.ToString().Contains(t))PostMessage(h,16,IntPtr.Zero,IntPtr.Zero);return true;},IntPtr.Zero);}}'; [W]::Go(${pid},'${title}')`
      ],
      { windowsHide: true, stdio: 'ignore' }
    ).on('close', res)
  )

let app, page
const opened = []
try {
  const open = (id, ...args) => {
    const child = spawn(
      B[id].exe,
      [`--user-data-dir=${B[id].root}`, '--no-first-run', '--no-default-browser-check', ...args],
      { stdio: 'ignore', env }
    )
    return child
  }
  // Local State có sẵn 2 profile + danh sách cũ còn sót, như sau khi trình duyệt đã tắt.
  for (const { root } of Object.values(B)) {
    for (const dir of ['Default', 'Profile 1']) mkdirSync(join(root, dir), { recursive: true })
    writeFileSync(
      join(root, 'Local State'),
      JSON.stringify({
        profile: {
          info_cache: { Default: { name: 'Chính' }, 'Profile 1': { name: 'Phụ' } },
          last_active_profiles: []
        }
      })
    )
  }
  writeFileSync(
    join(B.edge.root, 'Local State'),
    JSON.stringify({
      profile: {
        info_cache: { Default: { name: 'Chính' }, 'Profile 1': { name: 'Phụ' } },
        last_active_profiles: ['Default']
      }
    })
  )

  app = spawn(
    APP_EXE ?? join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe'),
    [
      ...(APP_EXE ? [] : [ROOT]),
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${join(TMP, 'data')}`
    ],
    {
      cwd: ROOT,
      stdio: 'ignore',
      env: { ...process.env, LOCALAPPDATA: local }
    }
  )
  let target
  await until(async () => {
    try {
      target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(
        (t) => t.type === 'page'
      )
    } catch {}
    return target
  }, 25000)
  page = await cdp(target.webSocketDebuggerUrl)
  const ev = async (expression) =>
    (await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }))
      .result?.value
  // Đọc đúng cái người dùng thấy: chấm trạng thái trên thẻ.
  const dot = (id, dir) =>
    ev(
      `[...document.querySelectorAll('[data-testid="native-profile-card"][data-browser-id="${id}"][data-dir-name="${dir}"] [role="img"]')].map(e=>e.getAttribute('aria-label')).find(l=>l==='Đang mở'||l==='Đã đóng')`
    )
  const onLabel = 'Đang mở'
  const isOn = async (id, dir) => (await dot(id, dir)) === onLabel
  await until(
    () => ev(`document.querySelectorAll('[data-testid="native-profile-card"]').length === 6`),
    10000
  )
  await sleep(4000)
  if (!isPersonalOpen('edge'))
    check(
      'Edge đã tắt/chạy nền, danh sách cũ còn sót → hiện đã đóng',
      !(await isOn('edge', 'Default')),
      String(await dot('edge', 'Default'))
    )

  // Như người dùng quay lại nhìn app: focus → quét ngay.
  const focusTimer = setInterval(() => void ev(`window.dispatchEvent(new Event('focus'))`), 3000)
  const flow = async (id) => {
    const main = open(
      id,
      '--profile-directory=Default',
      '--remote-debugging-port=0',
      'data:text/html,DEF'
    )
    const state = { id, main }
    opened.push(state)
    check(
      `${id}: mở Default → đang mở`,
      (state.t1 = await until(() => isOn(id, 'Default'), 16000)) !== null,
      `${state.t1}s`
    )
    check(`${id}: Profile 1 vẫn đã đóng`, !(await isOn(id, 'Profile 1')))
    const portFile = join(B[id].root, 'DevToolsActivePort')
    await until(() => existsSync(portFile), 8000)
    const [port, path] = readFileSync(portFile, 'utf8').split('\n')
    state.cdp = await cdp(`ws://127.0.0.1:${port}${path.trim()}`)
    open(id, '--profile-directory=Profile 1', 'data:text/html,<title>PPP</title>')
    const t2 = await until(() => isOn(id, 'Profile 1'), 16000)
    check(`${id}: mở thêm Profile 1 → đang mở`, t2 !== null, `${t2}s`)
    const tabs = async () =>
      (await state.cdp.send('Target.getTargets')).targetInfos.filter((t) => t.type === 'page')
    // Gửi WM_CLOSE như bấm nút X, chỉ tới cửa sổ PPP của đúng tiến trình này. Không đóng từng tab:
    // Cốc Cốc tự mở tab mới khi tab cuối bị đóng nên cửa sổ vẫn còn.
    // App nhận ra cửa sổ trước cả khi trang có tiêu đề → chờ tiêu đề rồi mới tìm cửa sổ theo nó.
    await until(async () => (await tabs()).some((t) => t.title === 'PPP'), 8000)
    await sleep(500)
    const ctx = (await tabs()).find((t) => t.title.includes('PPP'))?.browserContextId
    await closeWindow(main.pid, 'PPP')
    const t3 = await until(async () => !(await isOn(id, 'Profile 1')), 18000)
    check(
      `${id}: đóng cửa sổ Profile 1 → đã đóng, Default vẫn mở`,
      t3 !== null && (await isOn(id, 'Default')),
      `${t3}s, tab còn: [${(await tabs()).filter((t) => t.browserContextId === ctx).map((t) => t.url.slice(0, 60))}]`
    )
  }
  await Promise.all(Object.keys(B).map(flow))
  clearInterval(focusTimer)

  // Lọc + số đếm gồm cả profile gốc.
  await ev(
    `[...document.querySelectorAll('button')].find(b=>/profile đang mở$/.test(b.textContent.trim())).click()`
  )
  await sleep(500)
  const onCards = await ev(
    `document.querySelectorAll('[data-testid="native-profile-card"]').length`
  )
  const footer = await ev(
    `[...document.querySelectorAll('button')].find(b=>/profile đang mở$/.test(b.textContent.trim())).textContent.trim()`
  )
  check(
    'thanh dưới + lọc Đang mở khớp nhau',
    onCards === 3 && footer.startsWith('3 '),
    `${onCards} thẻ, "${footer}"`
  )
  await ev(
    `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Tất cả'&&b.hasAttribute('aria-pressed')).click()`
  )
  await ev(`window.api.profiles.create({name:'Profile app',browserId:'chrome'})`)
  await page.send('Page.reload')
  await sleep(1500)
  check(
    'nạp lại giao diện: trạng thái còn đúng',
    (await isOn('edge', 'Default')) && !(await isOn('edge', 'Profile 1'))
  )
  const shot = async (name) => {
    if (!SHOTS) return
    mkdirSync(SHOTS, { recursive: true })
    writeFileSync(
      join(SHOTS, name),
      Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')
    )
  }
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 720,
    deviceScaleFactor: 1,
    mobile: false
  })
  await sleep(500)
  await shot('s21-status-dark.png')
  await ev(`document.documentElement.setAttribute('data-theme','light')`)
  await sleep(400)
  await shot('s21-status-light.png')
  await ev(`document.documentElement.removeAttribute('data-theme')`)
  await ev(
    `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Tạo profile').click()`
  )
  await sleep(600)
  await shot('s21-create.png')
  check(
    'tiêu đề hộp tạo',
    await ev(`document.body.textContent.includes('Tạo profile mới tại thư mục app')`)
  )

  await page.send('Page.reload')
  await sleep(1500)

  // Mở + đóng TỪ APP, trên cả 3 trình duyệt. App không được phép mở exe thật ở đây (không có
  // --user-data-dir sẽ vào dữ liệu thật) → exe_path trỏ tới exe chuyển tiếp, gắn thư mục gốc GIẢ.
  const db = new Database(join(TMP, 'data', 'browser-manager.db'))
  const csPath = (text) => text.replaceAll('\\', '\\\\')
  for (const id of Object.keys(B)) {
    const cs = join(TMP, `${id}.cs`)
    B[id].fake = join(TMP, `fwd-${id}`, B[id].name)
    mkdirSync(dirname(B[id].fake), { recursive: true })
    writeFileSync(
      cs,
      `class P{static void Main(string[] a){var s="--user-data-dir=\\"${csPath(B[id].root)}\\" --no-first-run";foreach(var x in a)s+=" \\""+x+"\\"";System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("${csPath(B[id].exe)}",s){UseShellExecute=false});}}`
    )
    const csc = join(
      process.env.SystemRoot,
      'Microsoft.NET',
      'Framework64',
      'v4.0.30319',
      'csc.exe'
    )
    spawnSync(csc, ['/nologo', `/out:${B[id].fake}`, cs], { windowsHide: true })
    db.prepare('UPDATE browsers SET exe_path = ? WHERE id = ?').run(B[id].fake, id)
  }
  db.close()
  const list = await ev(`window.api.browsers.list()`)
  const usesFake = (id) =>
    existsSync(B[id].fake) && list.find((b) => b.id === id).exePath === B[id].fake
  if (!Object.keys(B).every(usesFake)) throw new Error('App không dùng exe chuyển tiếp — dừng')
  const mainButton = (id, dir) =>
    `document.querySelector('[data-testid="native-profile-card"][data-browser-id="${id}"][data-dir-name="${dir}"] button')`
  const buttonText = (id, dir) => ev(`${mainButton(id, dir)}.textContent.trim()`)
  for (const incognito of [false, true]) {
    const kind = incognito ? 'chỉ ẩn danh' : 'thường'
    await Promise.all(
      Object.keys(B).map(async (id) => {
        await ev(
          `window.api.profiles.launchNative({browserId:'${id}',dirName:'Profile 1',incognito:${incognito}})`
        )
        const t = await until(async () => (await buttonText(id, 'Profile 1')) === 'Đóng', 12000)
        check(
          `${id}: mở từ app (${kind}) → nút thành Đóng`,
          t !== null && (await isOn(id, 'Profile 1')),
          `${t}s`
        )
      })
    )
    if (!incognito) {
      await sleep(400)
      await shot('s21-close.png')
    }
    await Promise.all(
      Object.keys(B).map(async (id) => {
        await ev(`${mainButton(id, 'Profile 1')}.click()`)
        const t = await until(async () => (await buttonText(id, 'Profile 1')) === 'Mở', 12000)
        await sleep(1500)
        const main = opened.find((o) => o.id === id).main
        check(
          `${id}: bấm Đóng (${kind}) → chỉ Profile 1 đóng, Default còn nguyên`,
          t !== null &&
            !(await isOn(id, 'Profile 1')) &&
            (await isOn(id, 'Default')) &&
            main.exitCode === null,
          `${t}s`
        )
      })
    )
  }
  const codeOf = (ref) =>
    ev(`window.api.profiles.closeNative(${JSON.stringify(ref)}).then(()=>'ok',e=>e.code)`)
  const edgeRef = (dirName) => ({ browserId: 'edge', dirName })
  check('đóng profile đang tắt → im lặng', (await codeOf(edgeRef('Profile 1'))) === 'ok')
  check(
    'đóng profile không có → báo mã',
    (await codeOf(edgeRef('Profile 99'))) === 'NATIVE_PROFILE_NOT_FOUND'
  )
  check('dữ liệu sai kiểu → VALIDATION_ERROR', (await codeOf(edgeRef(5))) === 'VALIDATION_ERROR')

  // Trang chặn đóng: trình duyệt hỏi lại → app báo đúng và KHÔNG kill.
  open(
    'chrome',
    '--profile-directory=Profile 1',
    `data:text/html,<title>HOI</title><body onbeforeunload="return false">x`
  )
  await until(() => isOn('chrome', 'Profile 1'), 14000)
  const chromeCdp = opened.find((o) => o.id === 'chrome').cdp
  const asking = (await chromeCdp.send('Target.getTargets')).targetInfos.find(
    (t) => t.title === 'HOI'
  )
  if (asking) {
    // beforeunload chỉ có tác dụng sau khi trang từng được bấm.
    const tab = await cdp(`ws://${new URL(chromeCdp.ws.url).host}/devtools/page/${asking.targetId}`)
    for (const type of ['mousePressed', 'mouseReleased'])
      await tab.send('Input.dispatchMouseEvent', {
        type,
        x: 20,
        y: 20,
        button: 'left',
        clickCount: 1
      })
    tab.ws.close()
    const code = await codeOf({ browserId: 'chrome', dirName: 'Profile 1' })
    check(
      'trang hỏi trước khi đóng → NATIVE_CLOSE_PENDING, cửa sổ còn',
      code === 'NATIVE_CLOSE_PENDING' && (await isOn('chrome', 'Profile 1')),
      code
    )
  } else check('tìm thấy trang hỏi trước khi đóng', false)

  // Tắt hẳn trình duyệt.
  for (const state of opened) await Promise.race([state.cdp?.send('Browser.close'), sleep(3000)])
  for (const id of Object.keys(B)) {
    if (isPersonalOpen(id)) {
      console.log(`BỎ QUA ${id}: tắt hẳn — trình duyệt cá nhân đang mở cùng loại`)
      continue
    }
    const t = await until(async () => !(await isOn(id, 'Default')), 16000)
    check(`${id}: tắt hẳn → đã đóng`, t !== null, `${t}s`)
  }
  check(
    'không đóng nhầm trình duyệt cá nhân, không vào registry',
    Object.keys(await ev('window.api.profiles.statuses()')).length === 0
  )
} catch (err) {
  check('chạy hết script', false, err.stack)
} finally {
  for (const state of opened) {
    try {
      state.cdp?.ws.close()
    } catch {}
    if (state.main.exitCode === null)
      spawnSync('taskkill', ['/PID', String(state.main.pid), '/T', '/F'], { windowsHide: true })
  }
  if (app?.exitCode === null) {
    app.kill()
    await until(() => app.exitCode !== null || app.signalCode !== null, 5000)
  }
  await sleep(1500)
  rmSync(TMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 400 })
}
console.log(failures === 0 ? 'S21-STATUS: ALL PASS' : `S21-STATUS: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
