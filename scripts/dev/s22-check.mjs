// Kiểm tra S22: email Google trên thẻ profile (không đưa vào build). Email GIẢ trong LOCALAPPDATA
// tạm, không mở trình duyệt nào. Phần cuối đọc Chrome thật nhưng chỉ in SỐ LƯỢNG.
// Cần `npm run build` trước. Chạy: node scripts/dev/s22-check.mjs [thư mục ảnh]
import { spawn } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseGoogleAccounts } from '../../src/shared/google-accounts.ts'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const APP_EXE = process.env.APP_EXE ?? null
const SHOTS = process.argv[2] ?? null
const TMP = mkdtempSync(join(tmpdir(), 'bm s22 Phúc '))
const local = join(TMP, 'local')
const data = join(TMP, 'data')
const PORT = 9441
let failures = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail !== '' ? ` — ${detail}` : ''}`)
  if (!ok) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(fn, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) if (await fn()) return true
  return false
}

// ---------- Dữ liệu giả đúng định dạng Chrome ----------
const varint = (n) => (n < 128 ? [n] : [(n & 127) | 128, ...varint(n >> 7)])
const field = (n, value) => {
  if (typeof value === 'number') return Buffer.from([n << 3, value])
  const bytes = Buffer.from(value)
  return Buffer.concat([Buffer.from([(n << 3) | 2, ...varint(bytes.length)]), bytes])
}
const account = (email, signedOut = false) =>
  field(
    1,
    Buffer.concat([
      field(1, 1),
      field(2, 'Nguyễn Văn'),
      field(3, email),
      field(9, 1),
      ...(signedOut ? [field(14, 1)] : [])
    ])
  )
const prefs = ({ web = [], browser = [], raw }) =>
  JSON.stringify({
    gaia_cookie: { last_list_accounts_binary_data: raw ?? Buffer.concat(web).toString('base64') },
    account_info: browser.map((email) => ({ email, full_name: 'TEN-BI-MAT', gaia: '123' }))
  })
const parse = (input) => parseGoogleAccounts(prefs(input)).join()
check(
  'web + trình duyệt, không trùng',
  parse({ web: [account('An@gmail.com'), account('b@cty.vn')], browser: ['an@gmail.com'] }) ===
    'An@gmail.com,b@cty.vn'
)
check(
  'tài khoản đã đăng xuất bị loại, kể cả khi còn ở account_info',
  parse({
    web: [account('a@gmail.com', true), account('b@gmail.com')],
    browser: ['a@gmail.com']
  }) === 'b@gmail.com'
)
check(
  'danh sách web hỏng → dùng account_info',
  parse({ raw: 'CgX/////', browser: ['a@gmail.com'] }) === 'a@gmail.com'
)
check('không có gì → rỗng', parseGoogleAccounts('{}').length === 0 && parse({}) === '')
check(
  'kiểu lạ → bỏ qua',
  parseGoogleAccounts(
    '{"account_info":[1,{"email":5},{"email":"khong-phai"},null],"gaia_cookie":7}'
  ).length === 0
)

const chromeRoot = join(local, 'Google', 'Chrome', 'User Data')
const edgeRoot = join(local, 'Microsoft', 'Edge', 'User Data')
const put = (root, dir, text) => {
  mkdirSync(join(root, dir), { recursive: true })
  if (text !== null) writeFileSync(join(root, dir, 'Preferences'), text)
}
const names = {
  Default: 'Chính',
  'Profile 1': 'Nhiều',
  'Profile 2': 'Trống',
  'Profile 3': 'Hỏng',
  'Profile 4': 'Chưa mở'
}
put(chromeRoot, 'Default', prefs({ web: [account('mot.nguoi@gmail.com')] }))
put(
  chromeRoot,
  'Profile 1',
  prefs({
    web: [
      account('hai@gmail.com'),
      account('ba@congty.vn'),
      account('rat.dai.'.repeat(7) + '@gmail.com')
    ]
  })
)
put(chromeRoot, 'Profile 2', '{}')
put(chromeRoot, 'Profile 3', '{"account_info":[{"em')
put(chromeRoot, 'Profile 4', null)
put(edgeRoot, 'Default', prefs({ browser: ['microsoft@outlook.com'] }))
const cache = (o) =>
  JSON.stringify({
    profile: { info_cache: Object.fromEntries(Object.entries(o).map(([k, name]) => [k, { name }])) }
  })
writeFileSync(join(chromeRoot, 'Local State'), cache(names))
writeFileSync(join(edgeRoot, 'Local State'), cache({ Default: 'Edge chính' }))

const files = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name))
const snapshot = () =>
  files(local)
    .map((f) => `${f}:${statSync(f).size}:${statSync(f).mtimeMs}`)
    .sort()
    .join('\n')

const app = spawn(
  APP_EXE ?? join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe'),
  [...(APP_EXE ? [] : [ROOT]), `--remote-debugging-port=${PORT}`, `--user-data-dir=${data}`],
  { cwd: ROOT, stdio: 'ignore', env: { ...process.env, LOCALAPPDATA: local } }
)
try {
  let target
  await until(async () => {
    try {
      target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(
        (t) => t.type === 'page'
      )
    } catch {}
    return target
  }, 25000)
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((res, rej) => ((ws.onopen = res), (ws.onerror = rej)))
  let seq = 0
  const pending = new Map()
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data)
    pending.get(msg.id)?.(msg.result)
    pending.delete(msg.id)
  }
  const send = (method, params = {}) =>
    new Promise((res) => {
      pending.set(++seq, res)
      ws.send(JSON.stringify({ id: seq, method, params }))
    })
  const ev = async (expression) =>
    (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }))?.result?.value
  const shot = async (name) => {
    if (!SHOTS) return
    mkdirSync(SHOTS, { recursive: true })
    writeFileSync(
      join(SHOTS, name),
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')
    )
  }
  const cards = () =>
    ev(
      `Object.fromEntries([...document.querySelectorAll('[data-testid="native-profile-card"],[data-testid="profile-card"]')].map(c=>[c.querySelector('h3').textContent,c.querySelector('[data-testid="google-account"]').innerText.replace(/\\s+/g,' ').trim()]))`
    )
  const focus = () => ev(`window.dispatchEvent(new Event('focus'))`)
  const button = (label) => `document.querySelector('button[aria-label="${label}"]')`

  await until(
    () => ev(`!!window.api && !!document.querySelector('[data-testid="google-account"]')`),
    10000
  )
  const app1 = await ev(`window.api.profiles.create({name:'Của app',browserId:'chrome'})`)
  await ev(`window.api.profiles.create({name:'Của app 2',browserId:'coccoc'})`)
  mkdirSync(join(app1.userDataDir, 'Default'), { recursive: true })
  writeFileSync(
    join(app1.userDataDir, 'Default', 'Preferences'),
    prefs({ web: [account('trong.app@gmail.com')] })
  )
  const before = snapshot()
  await send('Page.reload')
  await until(async () => (await cards())?.['Chính'] === 'mot.nguoi@gmail.com', 10000)
  const c = await cards()
  check('profile gốc: 1 tài khoản', c['Chính'] === 'mot.nguoi@gmail.com', c['Chính'])
  check('profile gốc: nhiều tài khoản → +2', c['Nhiều'] === 'hai@gmail.com +2', c['Nhiều'])
  check(
    'không có tài khoản / chưa mở lần nào',
    c['Trống'] === 'Chưa thấy Gmail' && c['Chưa mở'] === 'Chưa thấy Gmail'
  )
  check(
    'file hỏng → báo chưa đọc được, thẻ khác vẫn hiện',
    c['Hỏng'] === 'Chưa đọc được tài khoản',
    c['Hỏng']
  )
  check(
    'Edge: không hiện nhầm tài khoản Microsoft',
    c['Edge chính'] === 'Microsoft Edge không cho biết Gmail',
    c['Edge chính']
  )
  check('profile app: có Gmail', c['Của app'] === 'trong.app@gmail.com', c['Của app'])
  check('profile app Cốc Cốc', c['Của app 2'] === 'Cốc Cốc không cho biết Gmail', c['Của app 2'])
  check(
    'chỉ trả email ra giao diện',
    !(await ev(`window.api.profiles.googleAccounts().then(JSON.stringify)`)).includes('TEN-BI-MAT')
  )

  await send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 720,
    deviceScaleFactor: 1,
    mobile: false
  })
  await sleep(400)
  await shot('s22-dark.png')
  await send('Emulation.setDeviceMetricsOverride', {
    width: 960,
    height: 600,
    deviceScaleFactor: 1,
    mobile: false
  })
  await sleep(400)
  await shot('s22-small.png')

  // Đăng nhập thêm / đăng xuất trong trình duyệt → thẻ đổi theo.
  check('app không đụng vào thư mục gốc', snapshot() === before)
  put(chromeRoot, 'Profile 2', prefs({ web: [account('moi@gmail.com')] }))
  put(chromeRoot, 'Default', prefs({ web: [account('mot.nguoi@gmail.com', true)], browser: [] }))
  await focus()
  check(
    'đăng nhập/đăng xuất → thẻ đổi theo',
    await until(async () => {
      const now = await cards()
      return now['Trống'] === 'moi@gmail.com' && now['Chính'] === 'Chưa thấy Gmail'
    }, 4000)
  )

  // Tìm theo email.
  const type = (text) =>
    ev(
      `(()=>{const i=document.querySelector('[data-testid="profile-search"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,${JSON.stringify(text)});i.dispatchEvent(new Event('input',{bubbles:true}))})()`
    )
  const shows = (want) => until(async () => Object.keys(await cards()).join() === want, 5000)
  const all = Object.keys(await cards()).join()
  await type('congty.vn')
  check('tìm theo email phụ', await shows('Nhiều'), Object.keys(await cards()).join())
  await type('trong.app')
  check('tìm theo email của profile app', await shows('Của app'))
  await type('')
  check('xoá ô tìm → hiện lại đủ', await shows(all))

  // Chi tiết + ẩn email.
  await ev(
    `[...document.querySelectorAll('[data-testid="native-profile-card"]')].find(c=>c.querySelector('h3').textContent==='Nhiều').querySelectorAll('button')[1].click()`
  )
  await sleep(500)
  const detail = `document.querySelector('[data-testid="native-profile-modal"]').innerText`
  check(
    'Chi tiết liệt kê đủ',
    /hai@gmail\.com[\s\S]*ba@congty\.vn[\s\S]*rat\.dai/.test(await ev(detail))
  )
  await shot('s22-detail.png')
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27
  })
  await sleep(500)
  await ev(`${button('Ẩn email')}.click()`)
  await sleep(300)
  // Cả trang, kể cả tooltip, không còn phần tên của email nào.
  const leak = () =>
    ev(`/hai@|ba@|moi@|trong\\.app@|rat\\.dai/.test(document.documentElement.outerHTML)`)
  check('ẩn email: cả trang và tooltip không còn email', !(await leak()), (await cards())['Nhiều'])
  await shot('s22-hidden.png')
  await send('Page.reload')
  await until(async () => (await cards())?.['Nhiều']?.includes('+2'), 8000)
  check('nạp lại vẫn ẩn', !(await leak()) && (await cards())['Nhiều'] === '••••••@gmail.com +2')
  await ev(`${button('Hiện email')}.click()`)
  await sleep(300)
  check('hiện lại', (await cards())['Nhiều'] === 'hai@gmail.com +2')
  check(
    'cài đặt sai kiểu → VALIDATION_ERROR',
    (await ev(`window.api.app.setSettings({hideEmails:'x'}).then(()=>'ok',e=>e.code)`)) ===
      'VALIDATION_ERROR'
  )
  check(
    'đổi giao diện không làm mất lựa chọn ẩn',
    (await ev(
      `window.api.app.setSettings({hideEmails:true}).then(()=>window.api.app.setSettings({theme:'light'})).then(s=>s.hideEmails&&s.theme==='light')`
    )) === true
  )
  ws.close()
} catch (err) {
  check('chạy hết script', false, err.stack)
} finally {
  app.kill()
  await until(() => app.exitCode !== null || app.signalCode !== null, 5000)
  await sleep(800)
  // Riêng tư: email không nằm trong DB, log hay bất kỳ file nào app ghi (trừ Preferences của profile).
  const leaked = files(data)
    .filter((f) => !f.endsWith('Preferences'))
    .filter((f) => {
      try {
        return /mot\.nguoi|hai@gmail|congty\.vn|trong\.app@/.test(readFileSync(f, 'latin1'))
      } catch {
        return false
      }
    })
  check(
    'email không được ghi ra đĩa (DB, log, cache)',
    leaked.length === 0,
    leaked.map((f) => f.slice(data.length)).join()
  )
  rmSync(TMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
}

// Chrome thật của máy này: chỉ in số lượng.
const real = join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'User Data')
if (existsSync(real)) {
  // Bỏ account_info để chắc chắn danh sách web (protobuf) đọc được trên dữ liệu thật.
  const webOnly = (text) => JSON.stringify({ gaia_cookie: JSON.parse(text).gaia_cookie })
  const counts = readdirSync(real)
    .filter((d) => /^(Default|Profile \d+)$/.test(d) && existsSync(join(real, d, 'Preferences')))
    .map((d) => {
      const text = readFileSync(join(real, d, 'Preferences'), 'utf8')
      return `${d}=${parseGoogleAccounts(text).length}(web ${parseGoogleAccounts(webOnly(text)).length})`
    })
  console.log(`INFO Chrome thật, số email mỗi profile: ${counts.join(' ')}`)
}
console.log(failures === 0 ? 'S22-CHECK: ALL PASS' : `S22-CHECK: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
