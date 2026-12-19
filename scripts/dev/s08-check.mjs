// Script kiểm tra tạm S08 (không đưa vào build): gọi DOM/window.api/__bmDev thật qua CDP.
// Cần chạy dev để có nút test dev (import.meta.env.DEV):
//   npx electron-vite dev -- --remote-debugging-port=9223
// Rồi: node scripts/dev/s08-check.mjs [main|corrupted] [thư mục ảnh]
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PORT = Number(process.env.CDP_PORT ?? 9223)
const MODE = process.argv[2] ?? 'main'
const SHOT_DIR = process.argv[3] ?? tmpdir()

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
const consoleMessages = []
ws.onmessage = (msg) => {
  const data = JSON.parse(msg.data)
  if (data.id && pending.has(data.id)) {
    pending.get(data.id)(data)
    pending.delete(data.id)
  } else if (data.method === 'Runtime.consoleAPICalled') {
    consoleMessages.push({
      type: data.params.type,
      text: data.params.args.map((a) => a.value ?? a.description ?? '').join(' ')
    })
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
    return { __exception: r.exceptionDetails.text, detail: r.exceptionDetails.exception?.description }
  }
  return r?.result?.value
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function screenshot(path) {
  const res = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
  writeFileSync(join(SHOT_DIR, path), Buffer.from(res.result.data, 'base64'))
}

async function pressKey(key, code, vk) {
  // Enter cần rawKeyDown + char mới kích hoạt click của <button> đang focus qua CDP.
  if (key === 'Enter') {
    await send('Input.dispatchKeyEvent', {
      type: 'rawKeyDown',
      key,
      code,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: vk
    })
    await send('Input.dispatchKeyEvent', { type: 'char', key, code, text: '\r', unmodifiedText: '\r' })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk })
    return
  }
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk })
}

const clickByText = (text) =>
  evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(text)})
    if (!b) return false
    b.click()
    return true
  })()`)

const toastDom = () =>
  evaluate(`(() => [...document.querySelectorAll('[data-toast-type]')].map((el) => ({
    type: el.getAttribute('data-toast-type'),
    role: el.getAttribute('role'),
    text: el.textContent.trim().slice(0, 60),
    hasProgress: !!el.querySelector('[data-toast-progress]')
  })))()`)

await send('Runtime.enable')
await send('Page.enable')
if (MODE === 'main') {
  // Chờ hook dev + app load xong.
  for (let i = 0; i < 40; i++) {
    if (await evaluate(`!!window.__bmDev`)) break
    await sleep(250)
  }
}
await sleep(800)

const R = { mode: MODE }

if (MODE === 'prod') {
  R.prod = await evaluate(`(async () => ({
    hasDevHook: !!window.__bmDev,
    hasDevSection: document.body.innerText.includes('TEST S08'),
    warnings: await window.api.app.getStartupWarnings(),
    title: document.title
  }))()`)
  console.log(JSON.stringify(R, null, 2))
  ws.close()
  process.exit(0)
}

if (MODE === 'corrupted') {
  R.warnings = await evaluate(`window.api.app.getStartupWarnings()`)
  // Toast warning tự tắt sau 6s nên reload trang rồi đọc ngay trong lúc còn hiện.
  await send('Page.reload')
  for (let i = 0; i < 40; i++) {
    if (await evaluate(`!!document.querySelector('h1')`)) break
    await sleep(250)
  }
  await sleep(600)
  R.toasts = await toastDom()
  await screenshot('s08-db-corrupted.png')
} else {
  R.startupWarnings = await evaluate(`window.api.app.getStartupWarnings()`)

  // errorMessage: ca lạ + VALIDATION_ERROR + thay param + thiếu param.
  R.errorMessage = await evaluate(`(() => {
    const f = window.__bmDev.errorMessage
    return {
      null: f(null),
      str: f('abc'),
      error: f(new Error('x')),
      unknownCode: f({ code: 'KHONG_CO' }),
      validationPort: f({ code: 'VALIDATION_ERROR', params: { field: 'port' } }),
      validationName: f({ code: 'VALIDATION_ERROR', params: { field: 'name' } }),
      validationMissing: f({ code: 'VALIDATION_ERROR' }),
      browser: f({ code: 'BROWSER_NOT_INSTALLED', params: { name: 'Chrome' } }),
      browserMissing: f({ code: 'BROWSER_NOT_INSTALLED' }),
      proxy: f({ code: 'PROXY_TEST_FAILED', params: { reason: 'timeout' } }),
      unknownWithErr: f({ code: 'UNKNOWN', params: { err: 'Chưa triển khai' } }),
      unknownNoErr: f({ code: 'UNKNOWN' }),
      dbCorrupted: f({ code: 'DB_CORRUPTED' })
    }
  })()`)

  // 4 loại toast bằng nút dev thật + screenshot dark.
  for (const label of ['Toast thành công', 'Toast thông tin', 'Toast cảnh báo', 'Toast lỗi']) {
    await clickByText(label)
    await sleep(150)
  }
  await sleep(400)
  R.fourToastsDark = await toastDom()
  await screenshot('s08-toasts-dark.png')

  // Light: đổi theme, chụp, trả về dark.
  await evaluate(
    `document.querySelector('button[aria-label="Chuyển đổi giao diện Sáng / Tối"]').click()`
  )
  await sleep(500)
  R.fourToastsLight = await toastDom()
  await screenshot('s08-toasts-light.png')
  await evaluate(
    `document.querySelector('button[aria-label="Chuyển đổi giao diện Sáng / Tối"]').click()`
  )
  await sleep(500)
  await evaluate(`window.__bmDev.dismissAllToasts()`)
  await sleep(400)

  // Thời gian tự tắt: success 4s, warning 6s, error không tự tắt.
  await evaluate(`(() => {
    window.__bmDev.pushToast({ type: 'success', title: 'T-success' })
    window.__bmDev.pushToast({ type: 'warning', title: 'T-warning' })
    window.__bmDev.pushToast({ type: 'error', title: 'T-error' })
    return true
  })()`)
  await sleep(4300)
  R.after43s = await evaluate(`window.__bmDev.toastTitles()`)
  await sleep(2000)
  R.after63s = await evaluate(`window.__bmDev.toastTitles()`)
  await evaluate(`window.__bmDev.dismissAllToasts()`)
  await sleep(400)

  // Hover tạm dừng đếm giờ: duration 1.5s, hover 2s vẫn còn, rời chuột thì tắt.
  await evaluate(`window.__bmDev.pushToast({ type: 'success', title: 'T-hover', duration: 1500 })`)
  await sleep(400)
  const center = await evaluate(`(() => {
    const el = document.querySelector('[data-toast-type="success"]')
    const r = el.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  })()`)
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: center.x, y: center.y })
  await sleep(2000)
  R.hoverStillThere = await evaluate(`window.__bmDev.toastTitles()`)
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 400, y: 300 })
  await sleep(1900)
  R.afterHoverLeave = await evaluate(`window.__bmDev.toastTitles()`)

  // Bắn 7 toast → còn 5, bỏ cũ nhất.
  R.sevenToasts = await evaluate(`(() => {
    for (let i = 1; i <= 7; i++) {
      window.__bmDev.pushToast({ type: 'info', title: 'T' + i, duration: 60000 })
    }
    return window.__bmDev.toastTitles()
  })()`)
  await evaluate(`window.__bmDev.dismissAllToasts()`)
  await sleep(400)

  // Confirm danger: focus Huỷ, Enter ngay → false.
  await clickByText('Confirm nguy hiểm')
  await sleep(600)
  R.confirmDangerFocus = await evaluate(
    `document.activeElement?.textContent.trim()`
  )
  await screenshot('s08-confirm-danger.png')
  await pressKey('Enter', 'Enter', 13)
  await sleep(600)
  R.confirmDangerEnter = {
    dialogGone: await evaluate(`!document.querySelector('[data-testid="confirm-dialog"]')`),
    toasts: await evaluate(`window.__bmDev.toastTitles()`)
  }
  await evaluate(`window.__bmDev.dismissAllToasts()`)
  await sleep(300)

  // Confirm thường: focus nút xác nhận, bấm → true.
  await evaluate(`(() => {
    window.__cr = null
    window.__bmDev
      .confirm({ title: 'Tiếp tục?', message: 'Kiểm tra confirm thường.', confirmText: 'Đồng ý' })
      .then((v) => { window.__cr = v })
    return true
  })()`)
  await sleep(600)
  R.confirmNormalFocus = await evaluate(`document.activeElement?.textContent.trim()`)
  await clickByText('Đồng ý')
  await sleep(500)
  R.confirmNormalResult = await evaluate(`window.__cr`)

  // Xếp hàng: 2 confirm liên tiếp, Esc cái đầu → cái hai hiện, xác nhận → [false, true].
  await evaluate(`(() => {
    window.__queue = []
    window.__bmDev.confirm({ title: 'Confirm 1', danger: true, confirmText: 'Xoá 1' })
      .then((v) => window.__queue.push(v))
    window.__bmDev.confirm({ title: 'Confirm 2', confirmText: 'Đồng ý 2' })
      .then((v) => window.__queue.push(v))
    return true
  })()`)
  await sleep(600)
  R.queueFirstTitle = await evaluate(
    `document.querySelector('[data-testid="confirm-dialog"] h2')?.textContent`
  )
  await pressKey('Escape', 'Escape', 27)
  await sleep(900)
  R.queueSecondTitle = await evaluate(
    `document.querySelector('[data-testid="confirm-dialog"] h2')?.textContent`
  )
  await clickByText('Đồng ý 2')
  await sleep(500)
  R.queueResults = await evaluate(`window.__queue`)

  // Confirm đè Modal khác: Esc chỉ đóng confirm, Esc nữa đóng modal.
  await clickByText('Modal test')
  await sleep(600)
  R.stackedClick = await clickByText('Mở confirm đè lên')
  await sleep(1000)
  R.stackedDebug = await evaluate(`(() => ({
    bodyHasConfirmTitle: document.body.innerText.includes('Xoá dữ liệu kiểm tra?'),
    dialogs: [...document.querySelectorAll('[role="dialog"]')].map((d) => d.getAttribute('data-testid')),
    toasts: window.__bmDev.toastTitles()
  }))()`)
  R.stacked = {
    confirmOpen: await evaluate(`!!document.querySelector('[data-testid="confirm-dialog"]')`),
    modalOpen: await evaluate(`!!document.querySelector('[data-testid="dev-test-modal"]')`),
    focus: await evaluate(`document.activeElement?.textContent.trim()`)
  }
  await screenshot('s08-confirm-over-modal.png')
  await pressKey('Escape', 'Escape', 27)
  await sleep(700)
  R.afterFirstEsc = {
    confirmOpen: await evaluate(`!!document.querySelector('[data-testid="confirm-dialog"]')`),
    modalOpen: await evaluate(`!!document.querySelector('[data-testid="dev-test-modal"]')`),
    toasts: await evaluate(`window.__bmDev.toastTitles()`)
  }
  await pressKey('Escape', 'Escape', 27)
  await sleep(700)
  R.afterSecondEsc = {
    modalOpen: await evaluate(`!!document.querySelector('[data-testid="dev-test-modal"]')`)
  }
  await evaluate(`window.__bmDev.dismissAllToasts()`)
  R.console = consoleMessages
}

console.log(JSON.stringify(R, null, 2))
ws.close()
process.exit(0)
