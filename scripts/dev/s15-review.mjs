// Kiểm tra bổ sung S15 (review) với Chrome/Edge thật, dữ liệu TẠM, chỉ tắt process do script mở.
// Cần `npm.cmd run build` trước. Chạy: node scripts/dev/s15-review.mjs <normal|noscan|slow>
//   normal: đóng êm nhiều lần, không nháy trạng thái, profile mồ côi, Edge, chạy taskkill tay.
//   noscan: app không gọi được PowerShell (PATH thiếu) → Đóng và trạng thái vẫn phải đúng.
//   slow: PowerShell chụp danh sách process xong 1,5s mới trả → dữ liệu cũ không được làm nháy trạng thái.
// Ba chế độ dùng cổng khác nhau nên chạy cùng lúc được.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const MODE = ['noscan', 'slow'].includes(process.argv[2]) ? process.argv[2] : 'normal'
const ROOT = resolve(import.meta.dirname, '../..')
const DIR = mkdtempSync(join(tmpdir(), 'bm s15r Phúc '))
// Chrome do app mở thừa kế socket cổng debug → mỗi lần mở app dùng cổng mới.
let cdp = { normal: 9380, noscan: 9390, slow: 9400 }[MODE]
let failures = 0
function check(name, pass, detail) {
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${pass ? '' : ` — ${JSON.stringify(detail)}`}`)
  if (!pass) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
const kill = (pid, ...flags) => {
  try {
    execFileSync('taskkill', ['/PID', String(pid), ...flags], {
      stdio: 'ignore',
      windowsHide: true
    })
  } catch {
    // Process đã tắt.
  }
}
const until = async (fn, ms) => {
  const start = Date.now()
  while (Date.now() - start < ms) {
    if (await fn()) return Date.now() - start
    await sleep(50)
  }
  return -1
}

/** powershell.exe giả: chạy PowerShell thật rồi ngủ 1,5s mới thoát. */
function buildSlowPowershell() {
  const bin = join(DIR, 'bin')
  mkdirSync(bin)
  const source = `using System; using System.Diagnostics; using System.Threading;
class P { static int Main() {
  var c = Environment.CommandLine; int i = c.IndexOf(" -NoProfile");
  var s = new ProcessStartInfo(Environment.SystemDirectory + @"\\WindowsPowerShell\\v1.0\\powershell.exe", c.Substring(i));
  s.UseShellExecute = false; var p = Process.Start(s); p.WaitForExit(); Thread.Sleep(1500); return p.ExitCode; } }`
  writeFileSync(join(bin, 'p.cs'), source)
  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `Add-Type -Path '${join(bin, 'p.cs')}' -OutputAssembly '${join(bin, 'powershell.exe')}' -OutputType ConsoleApplication`
    ],
    { windowsHide: true }
  )
  return bin
}
const slowBin = MODE === 'slow' ? buildSlowPowershell() : null

function appEnv() {
  const env = { ...process.env }
  if (slowBin) {
    const key = Object.keys(env).find((k) => k.toUpperCase() === 'PATH')
    env[key] = `${slowBin};${env[key]}`
  }
  if (MODE === 'noscan') {
    const key = Object.keys(env).find((k) => k.toUpperCase() === 'PATH')
    env[key] = env[key]
      .split(';')
      .filter((p) => !/powershell/i.test(p))
      .join(';')
  }
  return env
}

async function startApp() {
  const port = ++cdp
  const child = spawn(
    require('electron'),
    [ROOT, `--remote-debugging-port=${port}`, `--user-data-dir=${DIR}`],
    { stdio: 'ignore', env: appEnv() }
  )
  let page
  for (let i = 0; i < 80 && !page; i++) {
    await sleep(250)
    page = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2000) })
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
  const call = (method, ...args) =>
    ev(`window.api.profiles.${method}(...${JSON.stringify(args)}).then(
      (data) => ({ ok: true, data }), (e) => ({ ok: false, code: e.code, params: e.params }))`)
  for (let i = 0; i < 100; i++) {
    const chrome = (await ev(`window.api?.browsers.list()`))?.find?.((b) => b.id === 'chrome')
    if (chrome?.lastCheckedAt) break
    await sleep(100)
  }
  await ev(
    `window.__ev = []; window.api.on('profile:status-changed', (s) => window.__ev.push(s)); 1`
  )
  const stop = async () => {
    const exited = new Promise((r) => child.once('exit', r))
    void ev(`window.api.window.close()`)
    await Promise.race([exited, sleep(5000).then(() => child.kill())])
    ws.close()
    await sleep(300)
  }
  return { call, ev, stop }
}

const pids = new Set()
let app
try {
  app = await startApp()
  const create = async (browserId) =>
    (await app.call('create', { name: browserId, browserId })).data
  const launch = async (p) => {
    const r = await app.call('launch', { profileId: p.id, incognito: false, blockLocation: false })
    if (r.ok) pids.add(r.data.pid)
    return r
  }
  const running = async (p) => (await app.call('statuses')).data?.[p.id]?.running === true
  const exitType = (p) =>
    JSON.parse(readFileSync(join(p.userDataDir, 'Default', 'Preferences'), 'utf8')).profile
      ?.exit_type
  const chrome = await create('chrome')

  if (MODE === 'noscan') {
    const a = await launch(chrome)
    check('không có PowerShell: vẫn mở được', a.ok, a)
    await sleep(3000)
    const c = await app.call('close', chrome.id)
    check(
      'bấm Đóng → Chrome tắt thật, không chỉ đổi trạng thái',
      !alive(a.data.pid) && !(await running(chrome)),
      [c, alive(a.data.pid), await running(chrome)]
    )
    if (alive(a.data.pid)) kill(a.data.pid, '/T', '/F')
    await sleep(1000)
    const b = await launch(chrome)
    check('mở lại được', b.ok, b)
    await sleep(2500)
    kill(b.data?.pid ?? 0, '/T', '/F')
    const ms = await until(async () => !(await running(chrome)), 12000)
    check('tắt tay → trạng thái về đóng (không kẹt "đang mở")', ms >= 0, ms)
    const again = await launch(chrome)
    check('mở lại sau khi tắt tay', again.ok, again)
    await sleep(2500)
    // Mở lại app khi không quét được: profile mồ côi không được nhận, nhưng không được hỏng gì.
    await app.stop()
    app = await startApp()
    const dup = await launch(chrome)
    check(
      'mở lại app: bấm Mở khi Chrome còn chạy → PROFILE_ALREADY_RUNNING',
      dup.code === 'PROFILE_ALREADY_RUNNING',
      dup
    )
  } else if (MODE === 'slow') {
    const N = 4
    for (let i = 0; i < N; i++) {
      const r = await launch(chrome)
      if (!r.ok) check(`vòng ${i + 1}: mở được`, false, r)
      await sleep(3500 + i * 700)
      // Đóng khi app còn giữ kết quả quét chụp lúc Chrome chưa tắt.
      kill(r.data?.pid ?? 0, '/T', '/F')
      const ms = await until(async () => !(await running(chrome)), 12000)
      if (ms < 0) check(`vòng ${i + 1}: về đóng`, false, ms)
    }
    for (let i = 0; i < N; i++) {
      const r = await launch(chrome)
      if (!r.ok) check(`vòng ${N + i + 1}: mở được`, false, r)
      await sleep(2500 + i * 800)
      await app.call('close', chrome.id)
    }
    await sleep(6000)
    const seq = (await app.ev('window.__ev')).map((s) => (s.running ? 'M' : 'Đ')).join('')
    check('quét chậm: trạng thái không nháy', seq === 'MĐ'.repeat(N * 2), seq)
  } else {
    const times = []
    for (let i = 0; i < 6; i++) {
      const r = await launch(chrome)
      if (!r.ok) {
        check(`vòng ${i + 1}: mở được`, false, r)
        break
      }
      await sleep(2500 + i * 250)
      const t = Date.now()
      const c = await app.call('close', chrome.id)
      times.push(Date.now() - t)
      if (!c.ok || alive(r.data.pid)) check(`vòng ${i + 1}: đóng được`, false, c)
      if (exitType(chrome) !== 'Normal') check(`vòng ${i + 1}: đóng êm`, false, exitType(chrome))
    }
    await sleep(4500)
    const seq = (await app.ev('window.__ev')).map((s) => (s.running ? 'M' : 'Đ')).join('')
    check('6 vòng mở/đóng: trạng thái không nháy', seq === 'MĐ'.repeat(6), seq)
    console.log(`INFO thời gian bấm Đóng: ${times.join(', ')} ms`)
    check(
      'đóng êm nhanh, không phải chờ đóng cưỡng bức 5s',
      times.every((t) => t < 5000),
      times
    )

    // Edge + bấm đóng 2 lần cùng lúc
    const edge = await create('edge')
    const e = await launch(edge)
    await sleep(4000)
    const two = await Promise.all([app.call('close', edge.id), app.call('close', edge.id)])
    check(
      'Edge: đóng 2 lần cùng lúc đều xong, process tắt',
      two.every((r) => r.ok) && !alive(e.data.pid),
      two
    )
    const e2 = await launch(edge)
    await sleep(4000)
    kill(e2.data.pid)
    const bg = await until(async () => !(await running(edge)), 8000)
    console.log(
      `INFO Edge đóng cửa sổ: ${bg >= 0 ? `về đã đóng sau ${bg}ms` : 'còn chạy nền > 8s (E2)'}`
    )
    if (bg < 0) await app.call('close', edge.id)

    // Mồ côi: tắt app, mở lại, đóng
    const o = await launch(chrome)
    await sleep(3000)
    await app.stop()
    check('tắt app: Chrome sống tiếp', alive(o.data.pid))
    app = await startApp()
    check('mở lại app: thấy đang mở', await running(chrome))
    const t = Date.now()
    const oc = await app.call('close', chrome.id)
    check('đóng profile mồ côi', oc.ok && !alive(o.data.pid) && exitType(chrome) === 'Normal', [
      oc,
      exitType(chrome)
    ])
    console.log(`INFO đóng mồ côi ${Date.now() - t}ms`)
  }
} finally {
  for (const pid of pids) if (alive(pid)) kill(pid, '/T', '/F')
  await app?.stop()
  const log = join(DIR, 'logs', 'app.log')
  if (failures > 0 && existsSync(log)) {
    console.log(
      readFileSync(log, 'utf8')
        .split('\n')
        .filter((l) => /monitor|launcher/.test(l))
        .slice(-25)
        .join('\n')
    )
  }
  await sleep(1000)
  rmSync(DIR, { recursive: true, force: true, maxRetries: 8, retryDelay: 500 })
}
console.log(
  failures === 0 ? `S15-REVIEW ${MODE}: ALL PASS` : `S15-REVIEW ${MODE}: ${failures} FAIL`
)
process.exit(failures === 0 ? 0 : 1)
