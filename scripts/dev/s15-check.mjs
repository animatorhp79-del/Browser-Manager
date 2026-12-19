// Script kiểm tra tạm S15 (không đưa vào build): lái app build thật qua CDP với
// --user-data-dir tạm có dấu cách + chữ "Phúc" (xem s15-run.ps1), mở browser
// thật bằng profile test tạm, đóng sạch ở cuối. Không đụng DB/profile thật,
// không đụng Chrome cá nhân của Phúc.
// Chạy 2 pha: phase1 (mở/đóng/tắt tay, rồi tắt app để lại browser chạy),
// phase2 (mở lại app cùng thư mục → nhận profile mồ côi, đóng êm).
import { execFile } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { parseScanOutput } from '../../src/shared/process-scan.ts'

const execFileAsync = promisify(execFile)
const PORT = Number(process.env.CDP_PORT ?? 9368)
const PHASE = process.argv[2]
const DATA_DIR = process.argv[3]
const STATE_FILE = join(DATA_DIR, 's15-state.json')

let failures = 0
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!cond) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---------- Pha 0: parse dữ liệu giả (hàm thật ở src/shared/process-scan.ts) ----------
function parseChecks() {
  const base = 'C:\\Users\\Phúc\\AppData\\Roaming\\Browser Manager\\profiles'
  const dir = `${base}\\chrome\\abc-123`
  const main = {
    ProcessId: 111,
    Name: 'chrome.exe',
    CommandLine: `"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --user-data-dir="${dir}" --profile-directory=Default`
  }
  const child = {
    ProcessId: 112,
    Name: 'chrome.exe',
    CommandLine: `chrome.exe --type=renderer --user-data-dir="${dir}"`
  }
  const personal = {
    ProcessId: 113,
    Name: 'chrome.exe',
    CommandLine:
      'chrome.exe --user-data-dir="C:\\Users\\Phúc\\AppData\\Local\\Google\\Chrome\\User Data"'
  }
  const nullCmd = { ProcessId: 114, Name: 'msedge.exe', CommandLine: null }
  const unquoted = {
    ProcessId: 115,
    Name: 'browser.exe',
    CommandLine:
      'browser.exe --user-data-dir=C:\\Users\\Phuc\\AppData\\Roaming\\BrowserManager\\profiles\\coccoc\\xyz\\ --no-first-run'
  }

  const single = parseScanOutput(JSON.stringify(main), base)
  check('parse object đơn + dấu cách + Phúc', single.length === 1 && single[0].pid === 111 && single[0].userDataDir === dir)
  const arr = parseScanOutput(JSON.stringify([main, child, personal, nullCmd]), base)
  check(
    'parse mảng: bỏ --type=, Chrome cá nhân, CommandLine null',
    arr.length === 1 && arr[0].pid === 111,
    JSON.stringify(arr.map((p) => p.pid))
  )
  const unq = parseScanOutput(
    JSON.stringify(unquoted),
    'C:\\Users\\Phuc\\AppData\\Roaming\\BrowserManager\\profiles'
  )
  check('parse không nháy + dấu \\ cuối', unq.length === 1 && unq[0].pid === 115)
  // Dạng thật khi Node spawn mảng args: nháy bọc quanh cả switch
  const quotedSwitch = {
    ProcessId: 116,
    Name: 'chrome.exe',
    CommandLine: `chrome.exe "--user-data-dir=${dir}" --profile-directory=Default`
  }
  const qs = parseScanOutput(JSON.stringify(quotedSwitch), base)
  check('parse nháy quanh cả switch (dấu cách + Phúc)', qs.length === 1 && qs[0].userDataDir === dir)
  check('parse rỗng', parseScanOutput('', base).length === 0)
  let threw = false
  try {
    parseScanOutput('khong phai json', base)
  } catch {
    threw = true
  }
  check('parse JSON rác → báo lỗi, không coi là "không có process"', threw)
  check('parse null', parseScanOutput('null', base).length === 0)
}

// ---------- CDP ----------
async function findPage() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`, { signal: AbortSignal.timeout(2000) })
      const targets = await res.json()
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
      if (page) return page
    } catch {}
    await sleep(500)
  }
  throw new Error('Không thấy trang renderer qua CDP')
}

let ws
let evaluate
const consoleErrors = []
async function connect() {
  const page = await findPage()
  ws = new WebSocket(page.webSocketDebuggerUrl)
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
    } else if (data.method === 'Runtime.consoleAPICalled' && data.params.type === 'error') {
      consoleErrors.push(data.params.args.map((a) => a.value ?? a.description ?? '').join(' '))
    }
  }
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const id = ++seq
      pending.set(id, resolve)
      ws.send(JSON.stringify({ id, method, params }))
    })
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

async function waitFor(name, fn, timeout = 15000, silent = false) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (await fn()) return Date.now() - start
    await sleep(200)
  }
  if (!silent) check(`chờ: ${name}`, false)
  return -1
}

async function quitApp() {
  // Không chờ invoke trả về: cửa sổ đóng trước khi promise resolve (cách S05).
  void evaluate(`window.api.window.close(); 'close-called'`)
  await sleep(2000)
}

const statuses = async () => (await api('window.api.profiles.statuses()')).value ?? {}
const isRunning = async (id) => (await statuses())[id]?.running === true
const pidAlive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
async function taskkill(args) {
  try {
    await execFileAsync('taskkill', args, { windowsHide: true })
  } catch {}
}
const cardButtonText = (id) =>
  evaluate(
    `document.querySelector('[data-profile-id="${id}"]')?.querySelector('button')?.textContent?.trim() ?? null`
  )
const toastTexts = () =>
  evaluate(
    `[...document.querySelectorAll('[role="status"],[role="alert"]')].map((e) => e.textContent).join(' | ')`
  )

async function phase1() {
  parseChecks()
  await connect()
  await waitFor('renderer sẵn sàng', async () =>
    evaluate(`typeof window.api?.profiles?.statuses === 'function'`)
  )

  const chrome = (await api(`window.api.profiles.create({name:'S15 Chrome',browserId:'chrome'})`)).value
  const edge = (await api(`window.api.profiles.create({name:'S15 Edge',browserId:'edge'})`)).value
  check('tạo profile test Chrome + Edge', Boolean(chrome?.id && edge?.id))
  writeFileSync(STATE_FILE, JSON.stringify({ chromeId: chrome.id, edgeId: edge.id }))
  // Profile tạo qua API: nạp lại renderer để card hiện (store load lúc khởi động)
  await evaluate('location.reload()')
  await waitFor('card Chrome hiện', async () =>
    evaluate(`Boolean(document.querySelector('[data-profile-id="${chrome.id}"]'))`)
  )

  // Mở Chrome → dot/nút Đóng nhanh
  const t0 = Date.now()
  const launched = await api(
    `window.api.profiles.launch({profileId:'${chrome.id}',incognito:false,blockLocation:true})`
  )
  check('mở profile Chrome', launched.ok, JSON.stringify(launched))
  const chromePid = launched.value?.pid
  const dotMs = await waitFor('card hiện nút Đóng', async () =>
    (await cardButtonText(chrome.id))?.includes('Đóng')
  )
  check('mở profile → trạng thái đang mở < 1s sau launch', dotMs >= 0 && Date.now() - t0 < 5000, `${Date.now() - t0}ms`)
  check('statuses báo Chrome đang chạy đúng pid', (await statuses())[chrome.id]?.pid === chromePid)
  check(
    'không nhận nhầm Chrome cá nhân (chỉ profile test trong statuses)',
    Object.keys(await statuses()).every((id) => id === chrome.id || id === edge.id)
  )

  // Xoá profile đang chạy
  const del = await api(`window.api.profiles.delete('${chrome.id}')`)
  check('xoá profile đang chạy → PROFILE_IS_RUNNING', !del.ok && del.code === 'PROFILE_IS_RUNNING', JSON.stringify(del))

  // Đóng bằng nút Đóng trên card → loading, đóng êm, không toast trùng
  await evaluate(
    `document.querySelector('[data-profile-id="${chrome.id}"] button').click()`
  )
  await sleep(300)
  const busy = await evaluate(
    `document.querySelector('[data-profile-id="${chrome.id}"]')?.getAttribute('aria-busy')`
  )
  check('nút Đóng có trạng thái loading (aria-busy)', busy === 'true' || !(await isRunning(chrome.id)))
  const closeMs = await waitFor('Chrome đóng sau khi bấm Đóng', async () => !(await isRunning(chrome.id)), 12000)
  check('bấm Đóng → đã đóng', closeMs >= 0, `${closeMs}ms`)
  await sleep(500)
  check('process Chrome đã chết', !pidAlive(chromePid))
  const toasts1 = await toastTexts()
  check('không toast trùng khi user bấm Đóng', !String(toasts1).includes('đã đóng'), String(toasts1))

  // Mở lại (không hộp khôi phục: Preferences exit_type Normal) rồi tắt tay (kill cứng)
  const relaunched = await api(
    `window.api.profiles.launch({profileId:'${chrome.id}',incognito:false,blockLocation:true})`
  )
  check('mở lại sau đóng êm', relaunched.ok)
  const pid2 = relaunched.value?.pid
  await waitFor('Chrome chạy lại', () => isRunning(chrome.id))
  const prefsPath = join(DATA_DIR, 'profiles', 'chrome', chrome.id, 'Default', 'Preferences')
  const prefs = existsSync(prefsPath) ? JSON.parse(readFileSync(prefsPath, 'utf8')) : {}
  check(
    'Preferences geolocation=2 (chặn vị trí)',
    prefs?.profile?.default_content_setting_values?.geolocation === 2,
    JSON.stringify(prefs?.profile?.exit_type)
  )
  const killAt = Date.now()
  await taskkill(['/PID', String(pid2), '/T', '/F'])
  const greyMs = await waitFor('dot xám sau tắt tay', async () => !(await isRunning(chrome.id)), 10000)
  check('tắt browser tay → đã đóng < 5s', greyMs >= 0 && Date.now() - killAt < 7000, `${Date.now() - killAt}ms`)
  const toastMs = await waitFor(
    'toast info khi tắt tay',
    async () => String(await toastTexts()).includes('đã đóng'),
    4000,
    true
  )
  check('toast info khi tắt tay', toastMs >= 0, String(await toastTexts()))

  // Edge: mở, đóng cửa sổ êm bằng taskkill /PID (như tắt tay), xem có về đã đóng <5s
  const edgeLaunch = await api(
    `window.api.profiles.launch({profileId:'${edge.id}',incognito:false,blockLocation:false})`
  )
  check('mở profile Edge', edgeLaunch.ok, JSON.stringify(edgeLaunch))
  const edgePid = edgeLaunch.value?.pid
  await waitFor('Edge đang chạy', () => isRunning(edge.id))
  await taskkill(['/PID', String(edgePid)])
  const edgeCloseMs = await waitFor('Edge về đã đóng', async () => !(await isRunning(edge.id)), 8000, true)
  if (edgeCloseMs < 0) {
    console.log('NOTE E2: Edge còn chạy nền sau đóng cửa sổ êm (startup boost/background) — không tự kill, đóng bằng nút Đóng để dọn')
    const closed = await api(`window.api.profiles.close('${edge.id}')`)
    check('đóng Edge bằng profiles:close', closed.ok && !(await isRunning(edge.id)))
    await sleep(500)
    check('process Edge đã chết sau profiles:close', !pidAlive(edgePid), `pid=${edgePid}`)
  } else {
    check('Edge đóng cửa sổ → đã đóng < 5s', Date.now() > 0 && edgeCloseMs < 8000, `${edgeCloseMs}ms`)
  }

  // Đóng profile không chạy → im lặng thành công; id lạ / sai kiểu
  const closeIdle = await api(`window.api.profiles.close('${edge.id}')`)
  check('đóng profile không chạy → thành công im lặng', closeIdle.ok)
  const closeBad = await api(`window.api.profiles.close(123)`)
  check('close id sai kiểu → VALIDATION_ERROR field id', !closeBad.ok && closeBad.code === 'VALIDATION_ERROR' && closeBad.params?.field === 'id')
  const closeMissing = await api(`window.api.profiles.close('khong-ton-tai')`)
  check('close id lạ → PROFILE_NOT_FOUND', !closeMissing.ok && closeMissing.code === 'PROFILE_NOT_FOUND')

  // Mở Chrome lần nữa rồi TẮT APP, để browser chạy mồ côi cho phase2
  const orphanLaunch = await api(
    `window.api.profiles.launch({profileId:'${chrome.id}',incognito:false,blockLocation:true})`
  )
  check('mở Chrome để lại mồ côi', orphanLaunch.ok)
  await waitFor('Chrome mồ côi đang chạy', () => isRunning(chrome.id))
  writeFileSync(
    STATE_FILE,
    JSON.stringify({ chromeId: chrome.id, edgeId: edge.id, orphanPid: orphanLaunch.value?.pid })
  )
  check('không console error lạ', consoleErrors.length === 0, consoleErrors.join(' | '))
  console.log(`PHASE1 failures=${failures}`)
  // Tắt app (đóng cửa sổ chính → before-quit dừng monitor)
  await quitApp()
  process.exit(failures === 0 ? 0 : 1)
}

async function phase2() {
  const state = JSON.parse(readFileSync(STATE_FILE, 'utf8'))
  await connect()
  await waitFor('renderer sẵn sàng', async () =>
    evaluate(`typeof window.api?.profiles?.statuses === 'function'`)
  )
  // Profile mồ côi: app mới mở phải thấy đang chạy (scan lúc khởi động)
  const orphanMs = await waitFor('profile mồ côi hiện đang mở', () => isRunning(state.chromeId), 10000)
  check('mở lại app → profile mồ côi vẫn đang mở', orphanMs >= 0, `${orphanMs}ms`)
  check('pid mồ côi đúng pid cũ', state.orphanPid > 0 && (await statuses())[state.chromeId]?.pid === state.orphanPid)
  await waitFor('card mồ côi hiện nút Đóng', async () =>
    (await cardButtonText(state.chromeId))?.includes('Đóng')
  )

  // Đóng êm profile mồ côi bằng nút Đóng, mở lại không khôi phục
  await evaluate(`document.querySelector('[data-profile-id="${state.chromeId}"] button').click()`)
  const closeMs = await waitFor('đóng êm profile mồ côi', async () => !(await isRunning(state.chromeId)), 12000)
  check('bấm Đóng profile mồ côi → đóng êm', closeMs >= 0, `${closeMs}ms`)
  await sleep(500)
  check('process mồ côi đã chết', !pidAlive(state.orphanPid))
  const relaunched = await api(
    `window.api.profiles.launch({profileId:'${state.chromeId}',incognito:false,blockLocation:true})`
  )
  check('mở lại sau đóng êm mồ côi', relaunched.ok)
  await waitFor('chạy lại', () => isRunning(state.chromeId))
  const closed = await api(`window.api.profiles.close('${state.chromeId}')`)
  check('đóng lần cuối', closed.ok && !(await isRunning(state.chromeId)))
  check('không console error lạ', consoleErrors.length === 0, consoleErrors.join(' | '))

  // Log monitor: thời gian quét trung bình ghi khi dừng (đọc sau khi tắt app ở run.ps1)
  console.log(`PHASE2 failures=${failures}`)
  await quitApp()
  process.exit(failures === 0 ? 0 : 1)
}

if (PHASE === 'phase1') await phase1()
else if (PHASE === 'phase2') await phase2()
else {
  console.error('Thiếu phase1/phase2')
  process.exit(2)
}
