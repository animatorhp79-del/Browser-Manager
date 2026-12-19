// Script kiểm tra tạm S13 (không đưa vào build): lái UI thật qua CDP với
// --user-data-dir tạm (xem s13-run.ps1). Proxy HTTP local bằng proxy-chain.
// Cần `npm.cmd run build` trước. Không in IP/mật khẩu test ra console.
import { writeFileSync } from 'node:fs'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Server as ProxyChainServer } from 'proxy-chain'

const PORT = Number(process.env.CDP_PORT ?? 9348)
const SHOT_DIR = process.argv[3] ?? tmpdir()

let failures = 0
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!cond) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const httpProxy = new ProxyChainServer({ port: 0, host: '127.0.0.1' })
await httpProxy.listen()
const closedPort = await new Promise((resolve) => {
  const server = net.createServer()
  server.listen(0, '127.0.0.1', () => {
    const port = server.address().port
    server.close(() => resolve(port))
  })
})

async function findPage() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      const targets = await res.json()
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
      if (page) return page
    } catch {}
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('Không thấy trang renderer qua CDP')
}

const page = await findPage()
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.onopen = resolve
  ws.onerror = reject
})
let seq = 0
const pending = new Map()
const consoleErrors = []
ws.onmessage = (msg) => {
  const data = JSON.parse(msg.data)
  if (data.id && pending.has(data.id)) {
    pending.get(data.id)(data)
    pending.delete(data.id)
  } else if (data.method === 'Runtime.consoleAPICalled' && data.params.type === 'error') {
    consoleErrors.push(data.params.args.map((a) => a.value ?? a.description ?? '').join(' '))
  }
}
function send(method, params = {}) {
  const id = ++seq
  return new Promise((resolve) => {
    pending.set(id, resolve)
    ws.send(JSON.stringify({ id, method, params }))
  })
}
async function evaluate(expression) {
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
async function waitFor(name, expression, timeout = 10000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (await evaluate(expression)) return true
    await sleep(150)
  }
  check(`chờ: ${name}`, false)
  return false
}
async function screenshot(file) {
  const res = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(SHOT_DIR, file), Buffer.from(res.result.data, 'base64'))
}
async function pressKey(key, code, vk, modifiers = 0) {
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers
  })
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers
  })
}

const MANAGER = `document.querySelector('[data-testid="proxy-manager-modal"]')`
const FORM = `document.querySelector('[data-testid="proxy-form"]')`
const PROFILE_MODAL = `document.querySelector('[data-testid="profile-modal"]')`
const CONFIRM = `document.querySelector('[data-testid="confirm-dialog"]')`

const clickButton = (text, scope = 'document') =>
  evaluate(`(() => {
    const root = ${scope}
    if (!root) return false
    const b = [...root.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(text)})
    if (!b) return false
    b.click()
    return true
  })()`)

const setByLabel = (scope, label, value) =>
  evaluate(`(() => {
    const root = ${scope}
    if (!root) return false
    const lab = [...root.querySelectorAll('label')].find((x) => x.textContent.replace('*','').trim() === ${JSON.stringify(label)})
    const el = lab?.htmlFor ? document.getElementById(lab.htmlFor) : null
    if (!el) return false
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)})
    el.dispatchEvent(new Event('input', { bubbles: true }))
    // Ô Host chỉ tách chuỗi ghép khi rời ô (React nghe blur qua focusout).
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
    return el.value
  })()`)

const valueByLabel = (scope, label) =>
  evaluate(`(() => {
    const root = ${scope}
    if (!root) return null
    const lab = [...root.querySelectorAll('label')].find((x) => x.textContent.replace('*','').trim() === ${JSON.stringify(label)})
    const el = lab?.htmlFor ? document.getElementById(lab.htmlFor) : null
    return el ? el.value : null
  })()`)

const formText = () => evaluate(`${FORM}?.textContent ?? ''`)
const apiProxies = () => evaluate(`window.api.proxies.list()`)

await waitFor('app sẵn sàng', `!!window.api && document.body.textContent.includes('Quản lý proxy')`)

// 1. Mở modal từ Sidebar, danh sách rỗng
check('sidebar count proxy = 0', await evaluate(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Quản lý proxy'))
  return b?.textContent.includes('0') ?? false
})()`))
await evaluate(`[...document.querySelectorAll('button')].find((x) => x.textContent.includes('Quản lý proxy'))?.click()`)
await waitFor('modal proxy mở', `!!${MANAGER}`)
check('danh sách rỗng hiện mini empty', (await evaluate(`${MANAGER}.textContent`)).includes('Chưa có proxy nào'))
check('subtitle 0 proxy đã lưu', (await evaluate(`${MANAGER}.textContent`)).includes('0 proxy đã lưu'))

// 2. Dán nhanh các dạng
await setByLabel(FORM, 'Host', 'abc')
check('dán "abc" không vỡ form, giữ nguyên chuỗi',
  (await valueByLabel(FORM, 'Host')) === 'abc' && (await valueByLabel(FORM, 'Tên')) !== null)
await setByLabel(FORM, 'Host', '')
await setByLabel(FORM, 'Host', '1.2.3.4:8080:user:pa:ss')
check('dán host:port:user:pa:ss tách đúng, password "pa:ss"',
  (await valueByLabel(FORM, 'Host')) === '1.2.3.4' &&
  (await valueByLabel(FORM, 'Port')) === '8080' &&
  (await valueByLabel(FORM, 'Username')) === 'user' &&
  (await valueByLabel(FORM, 'Password')) === 'pa:ss')
await clickButton('Huỷ', FORM)
await sleep(200)
check('Huỷ reset form', (await valueByLabel(FORM, 'Host')) === '' && (await valueByLabel(FORM, 'Username')) === null)
await setByLabel(FORM, 'Host', 'socks5://u%40x:p@h.com:1080')
check('dán socks5://u%40x:p@h.com:1080 → user "u@x", type socks5',
  (await valueByLabel(FORM, 'Host')) === 'h.com' &&
  (await valueByLabel(FORM, 'Port')) === '1080' &&
  (await valueByLabel(FORM, 'Username')) === 'u@x' &&
  (await valueByLabel(FORM, 'Password')) === 'p' &&
  (await evaluate(`[...${FORM}.querySelectorAll('button')].find((b) => b.textContent.trim() === 'SOCKS5')?.getAttribute('aria-pressed')`)) === 'true')
await clickButton('Huỷ', FORM)
await sleep(200)

// 3. Tạo proxy A (HTTP local) + testDraft trước khi lưu + test(id) sau khi lưu
await setByLabel(FORM, 'Tên', 'Proxy A')
await setByLabel(FORM, 'Host', `127.0.0.1:${httpProxy.port}`)
check('dán host:port tách port', (await valueByLabel(FORM, 'Port')) === String(httpProxy.port))
await clickButton('Test kết nối', FORM)
await waitFor('banner test thành công (draft)', `${FORM}.textContent.includes('Kết nối thành công')`, 15000)
check('banner success có IP + ms', /IP: \S+/.test(await formText()) && /\d+ms/.test(await formText()))
await clickButton('Lưu', FORM)
await waitFor('proxy A vào danh sách', `document.querySelectorAll('[data-testid="proxy-list-item"]').length === 1`)
check('subtitle 1 proxy đã lưu', (await evaluate(`${MANAGER}.textContent`)).includes('1 proxy đã lưu'))
check('form chuyển sang Sửa proxy', (await formText()).includes('Sửa proxy'))
await clickButton('Test kết nối', FORM)
await waitFor('banner test thành công (id)', `${FORM}.textContent.includes('Kết nối thành công')`, 15000)
await waitFor('chấm xanh lastTest', `!!${MANAGER}.querySelector('[title="Test gần nhất: kết nối được"]')`)

// 4. Thêm proxy B có mật khẩu
await clickButton('Thêm proxy mới', MANAGER)
await sleep(200)
check('form tạo mới trống', (await formText()).includes('Thêm proxy mới') && (await valueByLabel(FORM, 'Tên')) === '')
await setByLabel(FORM, 'Tên', 'Proxy B')
await setByLabel(FORM, 'Host', '10.0.0.2')
await setByLabel(FORM, 'Port', '8080')
await evaluate(`[...${FORM}.querySelectorAll('button')].find((b) => b.textContent.includes('Xác thực'))?.click()`)
await sleep(150)
await setByLabel(FORM, 'Username', 'userb')
await setByLabel(FORM, 'Password', 'secretb')
await clickButton('Lưu', FORM)
await waitFor('proxy B vào danh sách', `document.querySelectorAll('[data-testid="proxy-list-item"]').length === 2`)
{
  const list = await apiProxies()
  const b = list.find((p) => p.name === 'Proxy B')
  check('B hasPassword=true, không lộ password', b?.hasPassword === true && !('password' in b))
}
check('ô password trống + placeholder đã lưu',
  (await valueByLabel(FORM, 'Password')) === '' &&
  (await evaluate(`(() => {
    const lab = [...${FORM}.querySelectorAll('label')].find((x) => x.textContent.trim() === 'Password')
    return document.getElementById(lab.htmlFor)?.placeholder ?? ''
  })()`)).includes('đã lưu'))
await screenshot('s13-dark.png')

// 5. Sửa dở B, bấm A → hỏi bỏ thay đổi; Huỷ vẫn ở B; đồng ý thì sang A
await setByLabel(FORM, 'Tên', 'Proxy B2')
await evaluate(`[...document.querySelectorAll('[data-testid="proxy-list-item"]')].find((x) => x.textContent.includes('Proxy A'))?.click()`)
await waitFor('confirm bỏ thay đổi hiện', `!!${CONFIRM} && ${CONFIRM}.textContent.includes('Bỏ thay đổi chưa lưu?')`)
await clickButton('Huỷ', CONFIRM)
await sleep(400)
check('Huỷ confirm → vẫn ở B với dữ liệu đang gõ', (await valueByLabel(FORM, 'Tên')) === 'Proxy B2')
await evaluate(`[...document.querySelectorAll('[data-testid="proxy-list-item"]')].find((x) => x.textContent.includes('Proxy A'))?.click()`)
await waitFor('confirm bỏ thay đổi hiện lại', `!!${CONFIRM}`)
await clickButton('Bỏ thay đổi', CONFIRM)
await sleep(400)
check('Bỏ thay đổi → sang form A', (await valueByLabel(FORM, 'Tên')) === 'Proxy A')

// 6. Sửa B không đụng password → Lưu → hasPassword vẫn true
await evaluate(`[...document.querySelectorAll('[data-testid="proxy-list-item"]')].find((x) => x.textContent.includes('Proxy B'))?.click()`)
await sleep(300)
check('quay lại B tên gốc', (await valueByLabel(FORM, 'Tên')) === 'Proxy B')
await clickButton('Lưu', FORM)
await sleep(600)
{
  const list = await apiProxies()
  check('lưu không đụng password → hasPassword vẫn true',
    list.find((p) => p.name === 'Proxy B')?.hasPassword === true)
}

// 7. Test proxy sai → banner đỏ tiếng Việt
await clickButton('Thêm proxy mới', MANAGER)
await sleep(200)
await setByLabel(FORM, 'Tên', 'Proxy Bad')
await setByLabel(FORM, 'Host', '127.0.0.1')
await setByLabel(FORM, 'Port', String(closedPort))
await clickButton('Test kết nối', FORM)
await waitFor('banner test thất bại', `${FORM}.textContent.includes('Kết nối thất bại')`, 15000)
{
  const text = await formText()
  check('banner đỏ tiếng Việt, không mã lỗi', text.includes('Proxy từ chối kết nối') && !text.includes('REFUSED'))
}
await clickButton('Đóng', MANAGER)
await waitFor('đóng khi sửa dở → hỏi bỏ thay đổi', `!!${CONFIRM}`)
await clickButton('Bỏ thay đổi', CONFIRM)
await waitFor('modal proxy đóng', `!${MANAGER}`)
check('sidebar count proxy = 2', await evaluate(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Quản lý proxy'))
  return b?.textContent.includes('2') ?? false
})()`))

// 8. Luồng từ ProfileModal: thêm proxy C, giữ dữ liệu, chọn sẵn; Esc chỉ đóng ProxyManager
await pressKey('n', 'KeyN', 78, 2)
await waitFor('modal tạo profile mở', `!!${PROFILE_MODAL}`)
await setByLabel(PROFILE_MODAL, 'Tên profile', 'Profile S13')
await evaluate(`(() => {
  const el = ${PROFILE_MODAL}.querySelector('textarea')
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, 'ghi chú giữ nguyên')
  el.dispatchEvent(new Event('input', { bubbles: true }))
})()`)
await clickButton('+ Thêm proxy mới', PROFILE_MODAL)
await waitFor('ProxyManager chồng lên ProfileModal', `!!${MANAGER} && !!${PROFILE_MODAL}`)
await setByLabel(FORM, 'Tên', 'Proxy C')
await setByLabel(FORM, 'Host', `127.0.0.1:${httpProxy.port}`)
await clickButton('Lưu', FORM)
await waitFor('ProxyManager đóng sau khi tạo C', `!${MANAGER}`)
await sleep(300)
check('ProfileModal còn nguyên dữ liệu', (await valueByLabel(PROFILE_MODAL, 'Tên profile')) === 'Profile S13' &&
  (await evaluate(`${PROFILE_MODAL}.querySelector('textarea')?.value`)) === 'ghi chú giữ nguyên')
check('proxy C được chọn sẵn trong ProfileModal', await evaluate(`(() => {
  const sel = ${PROFILE_MODAL}.querySelector('select')
  return sel?.selectedOptions[0]?.textContent.includes('Proxy C') ?? false
})()`))
await clickButton('+ Thêm proxy mới', PROFILE_MODAL)
await waitFor('ProxyManager mở lại', `!!${MANAGER}`)
await pressKey('Escape', 'Escape', 27)
await waitFor('Esc chỉ đóng ProxyManager', `!${MANAGER} && !!${PROFILE_MODAL}`)
check('sau Esc dữ liệu ProfileModal còn nguyên', (await valueByLabel(PROFILE_MODAL, 'Tên profile')) === 'Profile S13')
await clickButton('Tạo profile', PROFILE_MODAL)
await waitFor('card Profile S13 hiện', `[...document.querySelectorAll('[data-testid="profile-card"]')].some((c) => c.textContent.includes('Profile S13'))`)
check('card hiện dòng proxy C host:port', await evaluate(`(() => {
  const card = [...document.querySelectorAll('[data-testid="profile-card"]')].find((c) => c.textContent.includes('Profile S13'))
  return card?.textContent.includes('127.0.0.1:${httpProxy.port}') ?? false
})()`))

// 9. Xoá proxy C đang được profile dùng → confirm nêu số profile, card mất dòng proxy
await evaluate(`[...document.querySelectorAll('button')].find((x) => x.textContent.includes('Quản lý proxy'))?.click()`)
await waitFor('modal proxy mở lại', `!!${MANAGER}`)
await evaluate(`[...document.querySelectorAll('[data-testid="proxy-list-item"]')].find((x) => x.textContent.includes('Proxy C'))?.click()`)
await sleep(300)
await clickButton('Xoá', FORM)
await waitFor('confirm xoá hiện', `!!${CONFIRM} && ${CONFIRM}.textContent.includes('Xoá proxy')`)
check('confirm nêu 1 profile chuyển về không dùng proxy',
  (await evaluate(`${CONFIRM}.textContent`)).includes('1 profile đang dùng proxy này sẽ chuyển về không dùng proxy'))
await clickButton('Xoá', CONFIRM)
await waitFor('proxy C biến mất khỏi danh sách',
  `![...document.querySelectorAll('[data-testid="proxy-list-item"]')].some((x) => x.textContent.includes('Proxy C'))`)
await clickButton('Đóng', MANAGER)
await waitFor('modal đóng sau xoá', `!${MANAGER}`)
await sleep(400)
check('card mất dòng proxy, hiện Không dùng proxy', await evaluate(`(() => {
  const card = [...document.querySelectorAll('[data-testid="profile-card"]')].find((c) => c.textContent.includes('Profile S13'))
  return card !== undefined && !card.textContent.includes('127.0.0.1:${httpProxy.port}') && card.textContent.includes('Không dùng proxy')
})()`))

// 10. Light theme screenshot
await evaluate(`document.querySelector('button[title="Chuyển đổi giao diện Sáng / Tối"]')?.click()`)
await sleep(400)
check('đổi sang light', (await evaluate(`document.documentElement.getAttribute('data-theme')`)) === 'light')
await evaluate(`[...document.querySelectorAll('button')].find((x) => x.textContent.includes('Quản lý proxy'))?.click()`)
await waitFor('modal proxy mở ở light', `!!${MANAGER}`)
await sleep(400)
await screenshot('s13-light.png')
await clickButton('Đóng', MANAGER)
await sleep(300)

check('không console error lạ', consoleErrors.length === 0, consoleErrors.join(' | ').slice(0, 300))

console.log(failures === 0 ? 'S13-CHECK: ALL PASS' : `S13-CHECK: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
