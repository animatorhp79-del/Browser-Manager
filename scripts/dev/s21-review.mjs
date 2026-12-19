// Review S21 (không đưa vào build). Chạy app build với userData TẠM, LOCALAPPDATA TẠM chứa Local
// State giả; DB tạm được trỏ sang file exe GIẢ chỉ ghi lại tham số → thử được cả ca mở thành công mà
// không đụng trình duyệt thật. Nếu app không nhận đúng exe giả thì dừng, không mở gì.
// Cần `npm run build` trước. Chạy: node scripts/dev/s21-review.mjs [thư mục ảnh]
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

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const TMP = mkdtempSync(join(tmpdir(), 'bm s21 review '))
const SHOTS = process.argv[2] ?? null
const PORT = 9431
let failures = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail !== '' ? ` — ${detail}` : ''}`)
  if (!ok) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(fn, ms = 10000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await fn()) return true
  return false
}

const local = join(TMP, 'local')
const pf = join(TMP, 'pf')
const argLog = join(TMP, 'args.txt')
const EXES = {
  chrome: join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
  edge: join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  coccoc: join(pf, 'CocCoc', 'Browser', 'Application', 'browser.exe')
}
const ROOTS = {
  chrome: join(local, 'Google', 'Chrome', 'User Data'),
  edge: join(local, 'Microsoft', 'Edge', 'User Data'),
  coccoc: join(local, 'CocCoc', 'Browser', 'User Data')
}
const localState = (id, cache) => {
  for (const dir of Object.keys(cache)) mkdirSync(join(ROOTS[id], dir), { recursive: true })
  writeFileSync(join(ROOTS[id], 'Local State'), JSON.stringify({ profile: { info_cache: cache } }))
}

let app, ws
try {
  const cs = join(TMP, 'fake.cs')
  const fake = join(TMP, 'fake.exe')
  writeFileSync(
    cs,
    `class P{static void Main(string[] a){System.IO.File.AppendAllText(System.Environment.GetEnvironmentVariable("BM_FAKE_LOG"),System.Diagnostics.Process.GetCurrentProcess().ProcessName+"|"+string.Join("|",a)+"\\n");}}`
  )
  const csc = join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe')
  const built = spawnSync(csc, ['/nologo', `/out:${fake}`, cs], {
    windowsHide: true,
    encoding: 'utf8'
  })
  if (!existsSync(fake)) throw new Error(`Không tạo được exe giả: ${built.stdout}`)
  for (const exe of Object.values(EXES)) {
    mkdirSync(dirname(exe), { recursive: true })
    copyFileSync(fake, exe)
  }
  localState('chrome', { Default: { name: 'Công việc' }, 'Profile 2': { name: 'Hai' } })
  localState('edge', { Default: { name: 'Edge chính' } })
  localState('coccoc', { 'Profile 1': { name: 'Cốc Cốc một' } })

  app = spawn(
    join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe'),
    [ROOT, `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(TMP, 'data')}`],
    {
      cwd: ROOT,
      stdio: 'ignore',
      env: { ...process.env, LOCALAPPDATA: local, BM_FAKE_LOG: argLog }
    }
  )
  let page
  await until(async () => {
    try {
      page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(
        (t) => t.type === 'page'
      )
    } catch {}
    return page
  }, 25000)
  ws = new WebSocket(page.webSocketDebuggerUrl)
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
  const ev = async (expression) =>
    (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result
      ?.value
  const api = (expr) =>
    ev(
      `(async()=>{try{return{ok:true,value:await window.api.profiles.${expr}}}catch(e){return{ok:false,code:e?.code}}})()`
    )
  const click = (text, scope = 'document') =>
    ev(
      `(()=>{const b=[...${scope}.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)});b?.click();return !!b})()`
    )
  const cards = (id) => ev(`document.querySelectorAll('[data-testid="${id}"]').length`)
  const shot = async (name) => {
    if (!SHOTS) return
    mkdirSync(SHOTS, { recursive: true })
    writeFileSync(
      join(SHOTS, name),
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')
    )
  }
  await send('Page.enable')
  await until(() => ev('!!window.api'))
  await until(async () => (await cards('native-profile-card')) === 4)

  // An toàn: cả 3 exe phải là exe giả rồi mới được thử mở.
  // Chờ lượt dò lúc khởi động xong hẳn (nó ghi đường dẫn thật) rồi mới ghi đè trong DB tạm.
  await until(async () => (await ev('window.api.browsers.list()')).every((b) => b.lastCheckedAt))
  await ev('window.api.browsers.detect()')
  const db = new Database(join(TMP, 'data', 'browser-manager.db'))
  for (const [id, exe] of Object.entries(EXES)) {
    db.prepare('UPDATE browsers SET installed = 1, exe_path = ? WHERE id = ?').run(exe, id)
  }
  db.close()
  const patchedAt = Date.now()
  const assertFake = async () => {
    const list = await ev('window.api.browsers.list()')
    // App chỉ dò lại sau ≥ 60s mất focus; quá 45s thì không mở nữa cho chắc.
    if (Date.now() - patchedAt > 45000 || !list.every((b) => b.exePath === EXES[b.id]))
      throw new Error('App không dùng exe giả — dừng, không mở gì')
  }

  // 1. Mở thành công: đúng tham số, không thêm cờ nào.
  const lines = () => (existsSync(argLog) ? readFileSync(argLog, 'utf8').trim().split('\n') : [])
  const cases = [
    ['chrome', 'Profile 2', false, 'chrome|--profile-directory=Profile 2'],
    ['chrome', 'Default', true, 'chrome|--profile-directory=Default|--incognito'],
    ['edge', 'Default', true, 'msedge|--profile-directory=Default|--inprivate'],
    ['coccoc', 'Profile 1', true, 'browser|--profile-directory=Profile 1|--incognito']
  ]
  for (const [browserId, dirName, incognito, want] of cases) {
    await assertFake()
    const n = lines().length
    const r = await api(`launchNative(${JSON.stringify({ browserId, dirName, incognito })})`)
    await until(() => lines().length > n, 4000)
    const got = lines().slice(n).join(' / ')
    check(
      `mở ${browserId} ${dirName}${incognito ? ' ẩn danh' : ''}: tham số đúng`,
      r.ok && got === want,
      got
    )
  }
  const twice = { browserId: 'chrome', dirName: 'Default', incognito: false }
  const n2 = lines().length
  await assertFake()
  const pair = await ev(
    `Promise.allSettled([1,2].map(()=>window.api.profiles.launchNative(${JSON.stringify(twice)}))).then(r=>r.map(x=>x.status).join())`
  )
  await sleep(1500)
  check('gọi mở 2 lần cùng lúc: chỉ 1 cửa sổ', lines().length - n2 === 1, pair)
  check(
    'profile gốc không vào danh sách trạng thái',
    Object.keys((await api('statuses()')).value).length === 0
  )
  const listed = (await api('listNative()')).value.profiles
  check(
    'ghi lần mở cuối (ISO UTC)',
    /Z$/.test(listed.find((p) => p.dirName === 'Profile 2').lastLaunchedAt ?? '')
  )

  // 2. Thanh trạng thái "N profile đang mở" khi đang xem nguồn gốc.
  await api(`create({name:'App thử',browserId:'chrome'})`)
  await click('Trình duyệt gốc')
  await sleep(300)
  await ev(
    `[...document.querySelectorAll('button')].find(b=>/profile đang mở$/.test(b.textContent.trim()))?.click()`
  )
  await sleep(400)
  const running = await ev(
    `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Đang mở')?.getAttribute('aria-pressed')`
  )
  check('bấm "N profile đang mở" khi xem nguồn gốc → lọc Đang mở', running === 'true')
  await click('Mọi nguồn')
  await click('Tất cả')
  const created = (await api('list()')).value
  for (const p of created) await api(`delete('${p.id}')`)

  // 3. Hộp Chi tiết ở cửa sổ nhỏ nhất: nút Lưu phải bấm được.
  await send('Emulation.setDeviceMetricsOverride', {
    width: 960,
    height: 600,
    deviceScaleFactor: 1,
    mobile: false
  })
  await sleep(500)
  await shot('s21-grid-960.png')
  await click('Chi tiết')
  await sleep(700)
  await shot('s21-detail-960.png')
  const saveOk = await ev(
    `(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Lưu ghi chú');b?.scrollIntoView({block:'nearest'});const r=b?.getBoundingClientRect();return !!r&&r.bottom<=600&&r.top>=0&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})()`
  )
  check('960x600: nút Lưu ghi chú bấm được', saveOk === true)
  await click('Huỷ')
  await sleep(500)
  await click('Mở', `document.querySelector('[data-testid="native-profile-card"]')`)
  await sleep(700)
  await shot('s21-launch-960.png')
  await click('Huỷ')
  await send('Emulation.clearDeviceMetricsOverride')

  // 4. Danh sách trình duyệt không đọc được: không được báo "đã bị xoá".
  writeFileSync(join(ROOTS.edge, 'Local State'), '{hong')
  const note = await api(`updateNativeNotes({browserId:'edge',dirName:'Default',notes:'x'})`)
  check(
    'Local State hỏng, lưu ghi chú → mã lỗi đúng',
    note.code === 'NATIVE_LIST_UNREADABLE',
    note.code
  )
  const n4 = lines().length
  await assertFake()
  const open = await api(`launchNative({browserId:'edge',dirName:'Default',incognito:false})`)
  await sleep(500)
  check(
    'Local State hỏng, mở → mã lỗi đúng, không spawn',
    open.code === 'NATIVE_LIST_UNREADABLE' && lines().length === n4,
    open.code
  )

  // 5. 0 profile App: lúc nạp không được nháy "Chưa có profile nào" (Edge hỏng → đọc chậm 400ms).
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__empty=false;new MutationObserver(()=>{if(document.body?.textContent.includes('Chưa có profile nào'))window.__empty=true}).observe(document,{childList:true,subtree:true,characterData:true})`
  })
  await send('Page.reload')
  await sleep(500)
  await until(async () => (await cards('native-profile-card')) === 3)
  check('nạp lại: không nháy "Chưa có profile nào"', (await ev('window.__empty')) === false)

  // 6. Log không phình theo mỗi lần focus.
  const logFile = join(TMP, 'data', 'logs', 'app.log')
  const count = () => readFileSync(logFile, 'utf8').split('[native]').length
  const c0 = count()
  for (let i = 0; i < 4; i++) {
    await ev(`window.dispatchEvent(new Event('focus'))`)
    await sleep(700)
  }
  check('focus 4 lần không ghi thêm log', count() === c0, `${count() - c0} dòng`)
} catch (err) {
  check('chạy hết script', false, err.message)
} finally {
  try {
    ws?.close()
  } catch {}
  if (app?.exitCode === null) {
    app.kill()
    await until(() => app.exitCode !== null || app.signalCode !== null, 5000)
  }
  await sleep(800)
  rmSync(TMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 400 })
}
console.log(failures === 0 ? 'S21-REVIEW: ALL PASS' : `S21-REVIEW: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
