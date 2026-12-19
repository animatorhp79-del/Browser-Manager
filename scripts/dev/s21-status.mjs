// Kiểm tra trạng thái đang mở của profile gốc (S21, không đưa vào build).
// Trình duyệt THẬT chạy với --user-data-dir = thư mục gốc GIẢ trong LOCALAPPDATA tạm mà app đọc,
// nên đi đúng đường của profile gốc mà không đụng dữ liệu thật. Trình duyệt cá nhân đang mở sẵn
// cũng được tính là "có cửa sổ" → ca "tắt hẳn" chỉ chấm với loại không có cửa sổ cá nhân nào.
// Cần `npm run build` trước. Chạy: node scripts/dev/s21-status.mjs [thư mục ảnh]
import { spawn, spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'
import { parseActiveProfiles } from '../../src/shared/native-profiles.ts'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const TMP = mkdtempSync(join(tmpdir(), 'bm s21 status '))
const SHOTS = process.argv[2] ?? null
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
    join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe'),
    [ROOT, `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(TMP, 'data')}`],
    {
      cwd: ROOT,
      stdio: 'ignore',
      env: { ...process.env, LOCALAPPDATA: local, BM_FAKE_LOG: join(TMP, 'args.txt') }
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
    const ctx = (await tabs()).find((t) => t.title.includes('PPP'))?.browserContextId
    await closeWindow(main.pid, 'PPP')
    const t3 = await until(async () => !(await isOn(id, 'Profile 1')), 18000)
    check(
      `${id}: đóng cửa sổ Profile 1 → đã đóng, Default vẫn mở`,
      t3 !== null && (await isOn(id, 'Default')),
      `${t3}s, tab còn: [${(await tabs()).filter((t) => t.browserContextId === ctx).map((t) => t.url.slice(0, 60))}], Local State: ${parseActiveProfiles(readFileSync(join(B[id].root, 'Local State'), 'utf8')).join()}`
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

  // Mở từ app (exe giả): hiện đang mở ngay, rồi về đúng thực tế khi Local State không xác nhận.
  const cs = join(TMP, 'fake.cs')
  const fake = join(TMP, 'fake.exe')
  writeFileSync(cs, 'class P{static void Main(){}}')
  spawnSync(
    join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
    ['/nologo', `/out:${fake}`, cs],
    { windowsHide: true }
  )
  copyFileSync(fake, join(TMP, 'msedge.exe'))
  const db = new Database(join(TMP, 'data', 'browser-manager.db'))
  db.prepare("UPDATE browsers SET exe_path = ? WHERE id = 'edge'").run(join(TMP, 'msedge.exe'))
  db.close()
  if (
    (await ev(`window.api.browsers.list()`)).find((b) => b.id === 'edge').exePath !==
    join(TMP, 'msedge.exe')
  )
    throw new Error('App không dùng exe giả — dừng')
  await ev(
    `window.api.profiles.launchNative({browserId:'edge',dirName:'Profile 1',incognito:false})`
  )
  const t4 = await until(() => isOn('edge', 'Profile 1'), 8000)
  check('mở từ app → đang mở ngay, không chờ Local State', t4 !== null, `${t4}s`)
  const t5 = await until(async () => !(await isOn('edge', 'Profile 1')), 22000)
  check('không có cửa sổ thật → tự về đã đóng', t5 !== null, `${t5}s`)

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
