// Nghiệm thu bổ sung S20 (review) trên bản ĐÓNG GÓI + Chrome thật, dữ liệu và proxy TẠM:
// 3 profile Chrome song song mỗi cái một proxy auth (16), chặn vị trí (10), WebRTC (26),
// đóng êm + không hiện "Khôi phục trang" (21). Cần phiên desktop + đã `npm run dist`.
// Chạy: node scripts/dev/s20-review.mjs   (chỉ tắt process do script mở)
import { execFileSync, spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Server } from 'proxy-chain'

const ROOT = resolve(import.meta.dirname, '../..')
const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const EXE = join(ROOT, 'release', version, 'win-unpacked', 'Browser Manager.exe')
const DATA = mkdtempSync(join(tmpdir(), 'bm s20 dữ liệu '))
const CDP = 9871
let failures = 0
const check = (name, pass, detail = null) => {
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name} — ${JSON.stringify(detail)}`)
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
async function until(fn, ms) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const v = await fn()
    if (v) return v
    await sleep(200)
  }
  return null
}

// Trang thử: báo về quyền vị trí + các ICE candidate của WebRTC.
const reports = new Map()
const PAGE = `<!doctype html><meta charset=utf-8><title>thu s20</title><script>
(async () => {
  const geo = (await navigator.permissions.query({ name: 'geolocation' })).state
  const read = geo === 'denied' ? await new Promise(r => navigator.geolocation.getCurrentPosition(() => r('CÓ VỊ TRÍ'), e => r('lỗi ' + e.code), { timeout: 4000 })) : null
  const ice = []
  const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] })
  pc.createDataChannel('x')
  pc.onicecandidate = e => e.candidate && e.candidate.candidate && ice.push(e.candidate.candidate)
  await pc.setLocalDescription(await pc.createOffer())
  await new Promise(r => setTimeout(r, 5000))
  await fetch('/report' + location.search, { method: 'POST', body: JSON.stringify({ geo, read, ice }) })
})()</script>`
const web = createServer((req, res) => {
  const id = new URL(req.url, 'http://x').searchParams.get('id')
  if (req.method !== 'POST') return res.setHeader('content-type', 'text/html').end(PAGE)
  let body = ''
  req.on('data', (c) => (body += c)).on('end', () => (reports.set(id, JSON.parse(body)), res.end()))
})
await new Promise((r) => web.listen(0, '127.0.0.1', r))
const url = (id) => `http://127.0.0.1:${web.address().port}/?id=${id}`

// 3 proxy có mật khẩu, mỗi proxy ghi lại trang thử nào đi qua nó.
const proxies = []
for (let i = 1; i <= 3; i++) {
  const seen = new Set()
  const server = new Server({
    port: 0,
    host: '127.0.0.1',
    prepareRequestFunction: ({ username, password, request }) => {
      const id = /[?&]id=(\w+)/.exec(request.url ?? '')?.[1]
      const ok = username === `user${i}` && password === `s20@:/#${i}`
      if (ok && id) seen.add(id)
      return { requestAuthentication: !ok }
    }
  })
  await server.listen()
  proxies.push({ i, server, seen })
}

/** Có hộp "Khôi phục trang" trong cửa sổ của PID này không (đọc cây trợ năng Windows). */
const restoreBubble = (pid) =>
  execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8;
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$A=[Windows.Automation.AutomationElement]
$c=New-Object Windows.Automation.PropertyCondition($A::ProcessIdProperty,${pid})
foreach($k in 1..2){ $n=@(); foreach($w in $A::RootElement.FindAll('Children',$c)){ $n+=$w.Current.Name; $n+=$w.FindAll('Descendants',[Windows.Automation.Condition]::TrueCondition)|%{$_.Current.Name} }; Start-Sleep -Milliseconds 700 }
"tong=$($n.Count)"; $n | ?{ $_ -match 'Restore pages|Khôi phục (các )?trang' } | select -Unique`],
    { encoding: 'utf8', windowsHide: true, timeout: 30000 }
  ).trim()

const pids = []
const app = spawn(EXE, [`--remote-debugging-port=${CDP}`, `--user-data-dir=${DATA}`], { stdio: 'ignore' })
try {
  const page = await until(async () => {
    try {
      const l = await (await fetch(`http://127.0.0.1:${CDP}/json/list`, { signal: AbortSignal.timeout(1000) })).json()
      return l.find((t) => t.type === 'page')
    } catch {
      return null
    }
  }, 20000)
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))
  let seq = 0
  const pending = new Map()
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data)
    pending.get(d.id)?.(d.result?.exceptionDetails ? { error: d.result.exceptionDetails.exception?.description ?? 'lỗi' } : d.result?.result?.value)
  }
  const js = (expression) =>
    new Promise((r) => {
      pending.set(++seq, r)
      ws.send(JSON.stringify({ id: seq, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
    })
  const api = (path, arg) => js(`window.api.${path}(${arg === undefined ? '' : JSON.stringify(arg)})`)
  await until(() => js("typeof window.api === 'object'"), 5000)
  const chrome = await until(async () => (await api('browsers.list')).find((b) => b.id === 'chrome' && b.installed), 8000)

  const list = []
  for (const p of [...proxies, null]) {
    const proxy = p && (await api('proxies.create', { name: `P${p.i}`, type: 'http', host: '127.0.0.1', port: p.server.port, username: `user${p.i}`, password: `s20@:/#${p.i}` }))
    const prof = await api('profiles.create', { name: p ? `Proxy ${p.i}` : 'Không proxy', browserId: 'chrome', proxyId: proxy ? proxy.id : null })
    list.push({ id: prof.id, dir: prof.userDataDir, key: p ? `p${p.i}` : 'direct', proxy: p })
  }
  // Profile 1, 2 chặn vị trí; 3 và "không proxy" để mặc định làm đối chứng.
  const launched = await Promise.all(list.map((x, n) => api('profiles.launch', { profileId: x.id, incognito: false, blockLocation: n < 2 })))
  launched.forEach((r, n) => (list[n].pid = r.pid) && pids.push(r.pid))
  await sleep(4000)
  const st = await api('profiles.statuses')
  check('16. 3 profile Chrome có proxy riêng + 1 không proxy chạy cùng lúc', list.every((x) => alive(x.pid) && st[x.id]?.running) && new Set(list.map((x) => x.pid)).size === 4, list.map((x) => x.pid))

  // Mở trang thử trong đúng cửa sổ đang chạy (Chrome tự chuyển URL cho instance cũ).
  const open = (x) => spawn(chrome.exePath, [`--user-data-dir=${x.dir}`, '--profile-directory=Default', url(x.key)], { stdio: 'ignore' })
  list.forEach(open)
  await until(() => reports.size === 4, 25000)
  const R = (n) => reports.get(list[n].key)
  check('16. mỗi profile đi đúng proxy của mình, không lẫn', proxies.every((p) => [...p.seen].join() === `p${p.i}`), proxies.map((p) => [...p.seen]))
  check('7. vào được trang qua proxy có mật khẩu', [0, 1, 2].every((n) => R(n)), [...reports.keys()])
  check('10. chặn vị trí: trang bị từ chối', [0, 1].every((n) => R(n)?.geo === 'denied' && R(n)?.read === 'lỗi 1'), [0, 1].map((n) => [R(n)?.geo, R(n)?.read]))
  check('10. đối chứng: không chặn thì trang vẫn được hỏi', [2, 3].every((n) => R(n)?.geo === 'prompt'), [2, 3].map((n) => R(n)?.geo))
  const types = (n) => (R(n)?.ice ?? []).map((c) => /typ (\w+)/.exec(c)?.[1])
  check('26. đối chứng: không proxy thì WebRTC thấy IP mạng (srflx)', types(3).includes('srflx'), types(3))
  check('26. có proxy: WebRTC không lộ địa chỉ nào qua UDP', [0, 1, 2].every((n) => R(n) && !R(n).ice.some((c) => / udp /i.test(c) || /typ srflx/.test(c))), [0, 1, 2].map(types))

  // Đóng êm bằng đúng lệnh của nút Đóng.
  const closing = []
  for (const x of list) {
    const t = Date.now()
    const r = await api('profiles.close', x.id)
    closing.push({ ms: Date.now() - t, dead: !alive(x.pid), err: r?.error })
  }
  const log = readFileSync(join(DATA, 'logs', 'app.log'), 'utf8')
  check('21. đóng êm dưới 2s, không phải đóng cưỡng bức', closing.every((c) => c.dead && c.ms < 2000) && !/cưỡng bức/.test(log), closing)
  const exitType = list.map((x) => JSON.parse(readFileSync(join(x.dir, 'Default', 'Preferences'), 'utf8')).profile.exit_type)
  check('21. Chrome tự ghi đã thoát bình thường', exitType.every((e) => e === 'Normal'), exitType)

  const again = await api('profiles.launch', { profileId: list[3].id, incognito: false, blockLocation: false })
  pids.push(again.pid)
  await sleep(4000)
  const bubble = restoreBubble(again.pid)
  check('21. mở lại không có hộp Khôi phục trang', /^tong=\d{2,}$/.test(bubble), bubble)
  await api('profiles.close', list[3].id)

  // Đối chứng: giả lập Chrome bị tắt ngang rồi mở KHÔNG qua app → hộp phải hiện, chứng tỏ cách dò đúng.
  const prefFile = join(list[3].dir, 'Default', 'Preferences')
  const pref = JSON.parse(readFileSync(prefFile, 'utf8'))
  pref.profile.exit_type = 'Crashed'
  writeFileSync(prefFile, JSON.stringify(pref))
  const raw = spawn(chrome.exePath, [`--user-data-dir=${list[3].dir}`, '--profile-directory=Default', '--no-first-run'], { stdio: 'ignore' })
  pids.push(raw.pid)
  await sleep(4000)
  const control = restoreBubble(raw.pid)
  check('21. đối chứng: cách dò nhận ra được hộp Khôi phục trang', /Restore pages|Khôi phục/.test(control), control)
  ws.close()
} catch (err) {
  check('script không lỗi', false, String(err.stack))
} finally {
  for (const pid of [...pids, app.pid]) {
    if (!alive(pid)) continue
    try {
      execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
    } catch {}
  }
  web.closeAllConnections()
  web.close()
  await Promise.race([Promise.all(proxies.map((p) => p.server.close(true))), sleep(3000)])
  await sleep(1500)
  rmSync(DATA, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 })
}
console.log(failures === 0 ? 'S20-REVIEW: ALL PASS' : `S20-REVIEW: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
