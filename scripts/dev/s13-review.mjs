// Kiểm tra bổ sung S13 (review): gõ phím thật + sự kiện paste giả lập (không đụng clipboard máy).
// Tự mở/tắt app build với thư mục dữ liệu TẠM, proxy giả trên máy nên không cần internet.
// Cần `npm.cmd run build` trước. Chạy: node scripts/dev/s13-review.mjs [thư mục lưu ảnh]
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const ROOT = resolve(import.meta.dirname, '../..')
const DIR = mkdtempSync(join(tmpdir(), 'bm-s13r-'))
const CDP = 9350
let failures = 0
function check(name, pass, detail) {
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${pass ? '' : ` — ${JSON.stringify(detail)}`}`)
  if (!pass) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const proxy = http.createServer((_q, r) =>
  r
    .writeHead(200, { 'content-type': 'application/json' })
    .end(JSON.stringify({ status: 'success', query: '203.0.113.7', countryCode: 'VN' }))
)
await new Promise((ok) => proxy.listen(0, '127.0.0.1', ok))
const PORT = proxy.address().port

const child = spawn(
  require('electron'),
  [ROOT, `--remote-debugging-port=${CDP}`, `--user-data-dir=${DIR}`],
  { stdio: 'ignore' }
)
let ws
let seq = 0
const pending = new Map()
async function connect() {
  for (let i = 0; i < 80; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${CDP}/json/list`)).json()
      const page = list.find((t) => t.type === 'page')
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl)
        ws.onmessage = (m) => {
          const d = JSON.parse(m.data)
          pending.get(d.id)?.(d)
          pending.delete(d.id)
        }
        return await new Promise((ok, no) => ((ws.onopen = ok), (ws.onerror = no)))
      }
    } catch {
      // app chưa mở cổng
    }
    await sleep(250)
  }
  throw new Error('Không kết nối được app')
}
const send = (method, params = {}) =>
  new Promise((ok) => {
    pending.set(++seq, ok)
    ws.send(JSON.stringify({ id: seq, method, params }))
  })
async function ev(expression) {
  const r = (
    await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  ).result
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description)
  return r.result.value
}
async function until(expression, ms = 5000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50))
    if (await ev(expression)) return true
  return false
}
async function key(k, code, vk, text) {
  const base = { key: k, code, windowsVirtualKeyCode: vk }
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, text })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
}
async function type(text) {
  for (const c of text) await send('Input.dispatchKeyEvent', { type: 'char', text: c })
}
const FORM = `document.querySelector('[data-testid="proxy-form"]')`
const MANAGER = `document.querySelector('[data-testid="proxy-manager-modal"]')`
const CONFIRM = `document.querySelector('[data-testid="confirm-dialog"]')`
const field = (label) =>
  `document.getElementById([...${FORM}.querySelectorAll('label')].find((x) => x.textContent.replace('*','').trim() === '${label}')?.htmlFor)`
const val = (label) => ev(`${field(label)}?.value ?? null`)
const focus = (label) => ev(`(() => { const e = ${field(label)}; e.focus(); e.select() })()`)
const click = (text, scope = FORM) =>
  ev(
    `[...${scope}.querySelectorAll('button')].find((b) => b.textContent.trim() === '${text}')?.click()`
  )
const paste = async (text) => {
  await focus('Host')
  // Trả true nếu form tự tách (preventDefault).
  return ev(`(() => {
    const d = new DataTransfer(); d.setData('text', ${JSON.stringify(text)})
    return !${field('Host')}.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }))
  })()`)
}
const values = async () => [
  await val('Host'),
  await val('Port'),
  await val('Username'),
  await val('Password')
]
const fresh = async () => {
  await click('Huỷ')
  await sleep(100)
}
const visible = (expr) =>
  ev(`(() => { const e = ${expr}; if (!e) return false
    const a = e.getBoundingClientRect(), p = ${FORM}.parentElement.getBoundingClientRect()
    return a.top >= p.top - 1 && a.bottom <= p.bottom + 1 })()`)
const openManager = () =>
  ev(
    `[...document.querySelectorAll('button')].find((x) => x.textContent.includes('Quản lý proxy')).click()`
  )

try {
  await connect()
  await until(`!!window.api && document.body.textContent.includes('Quản lý proxy')`, 10000)
  await openManager()
  await until(`!!${FORM}`)
  await sleep(300)

  // --- Gõ tay (không dán) ---
  await focus('Host')
  await type('1.2.3.4:3128')
  await key('Tab', 'Tab', 9)
  await sleep(100)
  check(
    'gõ tay "1.2.3.4:3128" rồi Tab → host và cổng đúng',
    (await val('Host')) === '1.2.3.4' && (await val('Port')) === '3128',
    await values()
  )
  await fresh()
  await focus('Host')
  await type('1.2.3.4:3128:me:pa:ss')
  await key('Tab', 'Tab', 9)
  await sleep(100)
  check(
    'gõ tay cả user:pass',
    JSON.stringify(await values()) === JSON.stringify(['1.2.3.4', '3128', 'me', 'pa:ss']),
    await values()
  )
  await fresh()

  // --- Dán ---
  const pasted = [
    ['1.2.3.4:8080:user:pass', ['1.2.3.4', '8080', 'user', 'pass']],
    ['  1.2.3.4:8080:user:pa:ss \r\n', ['1.2.3.4', '8080', 'user', 'pa:ss']],
    ['socks5://u%40x:p@h.com:1080', ['h.com', '1080', 'u@x', 'p']],
    ['http://u:p@1.2.3.4:81/', ['1.2.3.4', '81', 'u', 'p']],
    ['[2001:db8::1]:82:u:p', ['[2001:db8::1]', '82', 'u', 'p']]
  ]
  for (const [text, want] of pasted) {
    await paste(text)
    await sleep(100)
    check(
      `dán ${JSON.stringify(text)}`,
      JSON.stringify(await values()) === JSON.stringify(want),
      await values()
    )
    await fresh()
  }
  for (const text of [
    'abc',
    'ftp://1.2.3.4:80',
    '1.2.3.4:cong',
    '1.2.3.4:99999',
    '1.1.1.1:80:a:b\n2.2.2.2:80:c:d'
  ])
    check(
      `dán ${JSON.stringify(text)} → không tự điền`,
      (await paste(text)) === false,
      await values()
    )
  await fresh()

  // --- Cấu hình forwarder không dùng được → chặn ở form (S16) ---
  for (const [text, message] of [
    ['socks4://u:p@1.2.3.4:1080', 'SOCKS4 không hỗ trợ mật khẩu'],
    ['http://a%3Ab:p@1.2.3.4:81', 'không được chứa dấu ":"']
  ]) {
    await paste(text)
    await sleep(100)
    await focus('Tên')
    await type('P')
    await click('Lưu')
    await sleep(300)
    check(
      `lưu ${text} → báo lỗi ngay ở form`,
      (await ev(`${FORM}.textContent`)).includes(message) &&
        (await ev(`window.api.proxies.list().then((l) => l.length)`)) === 0,
      await values()
    )
    await fresh()
    if (await ev(`!!${CONFIRM}`)) await click('Bỏ thay đổi', CONFIRM)
    await sleep(100)
  }

  // --- Cổng phải là chữ số ---
  await focus('Tên')
  await type('P')
  await focus('Host')
  await type('127.0.0.1')
  await focus('Port')
  await type('1e3')
  await click('Lưu')
  await sleep(300)
  check(
    'cổng "1e3" bị từ chối',
    (await ev(`window.api.proxies.list().then((l) => l.length)`)) === 0
  )

  // --- Kết quả test và lỗi phải nhìn thấy được trong khung cuộn ---
  await focus('Port')
  await type(String(PORT))
  await ev(
    `[...${FORM}.querySelectorAll('button')].find((b) => b.textContent.includes('Xác thực'))?.click()`
  )
  await sleep(100)
  await click('Test kết nối')
  const banner = `[...${FORM}.querySelectorAll('[role=alert]')].find((e) => e.textContent.includes('thành công'))`
  check('test ok', await until(`!!${banner}`, 9000))
  await sleep(200)
  check(
    'mở khu Xác thực: kết quả test vẫn nhìn thấy, không nằm dưới nếp cuộn',
    await visible(banner)
  )
  if (process.argv[2]) {
    const shot = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(join(process.argv[2], 's13-review.png'), Buffer.from(shot.result.data, 'base64'))
  }
  await focus('Tên')
  await key('Backspace', 'Backspace', 8)
  await ev(`(${FORM}.parentElement.scrollTop = 9999)`)
  await click('Lưu')
  await sleep(300)
  check(
    'lưu thiếu tên: cuộn tới ô lỗi',
    await visible(
      `[...${FORM}.querySelectorAll('p,span,div')].find((e) => e.children.length === 0 && e.textContent.startsWith('Tên proxy không được'))`
    )
  )

  // --- Đóng modal khi đang sửa dở ---
  await type('Dở')
  await key('Escape', 'Escape', 27)
  check(
    'Esc khi sửa dở → hỏi bỏ thay đổi',
    await until(`${CONFIRM}?.textContent.includes('Bỏ thay đổi chưa lưu') ?? false`, 1000)
  )
  if (await ev(`!!${CONFIRM}`)) {
    await click('Huỷ', CONFIRM)
    await until(`!${CONFIRM}`)
    check('chọn Huỷ → còn nguyên dữ liệu', (await val('Tên')) === 'Dở', await values())

    // --- Enter ngay trong ô Host khi chuỗi chưa tách ---
    await focus('Host')
    await type(`127.0.0.1:${PORT}`)
    await key('Enter', 'Enter', 13, '\r')
    await sleep(500)
    const list = await ev(`window.api.proxies.list()`)
    check(
      'Enter trong ô Host → tách rồi lưu',
      list[0]?.host === '127.0.0.1' && list[0]?.port === PORT,
      list
    )
    await key('Escape', 'Escape', 27)
    check('đã lưu, Esc → đóng luôn không hỏi', await until(`!${MANAGER} && !${CONFIRM}`, 1500))
  }
} finally {
  ws?.close()
  const exited = new Promise((r) => child.once('exit', r))
  child.kill()
  await exited
  await sleep(300)
  rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
}
console.log(failures === 0 ? 'S13-REVIEW: ALL PASS' : `S13-REVIEW: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
