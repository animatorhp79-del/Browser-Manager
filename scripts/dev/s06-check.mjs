// Script kiểm tra tạm S06 (không đưa vào build): gọi DOM thật trong renderer qua CDP.
// Chạy: electron . --remote-debugging-port=9223  rồi  node scripts/dev/s06-check.mjs
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PORT = 9223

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
ws.onmessage = (msg) => {
  const data = JSON.parse(msg.data)
  if (data.id && pending.has(data.id)) {
    pending.get(data.id)(data)
    pending.delete(data.id)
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

async function key(keyName, code, vk, modifiers = 0) {
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown', key: keyName, code, windowsVirtualKeyCode: vk, modifiers
  })
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp', key: keyName, code, windowsVirtualKeyCode: vk, modifiers
  })
  await sleep(120)
}

async function screenshot(path) {
  const res = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
  writeFileSync(join(process.argv[2] ?? tmpdir(), path), Buffer.from(res.result.data, 'base64'))
}

await send('Runtime.enable')
await send('Page.enable')
await sleep(800)

const R = {}

// 1. Storybook hiện đủ component
R.dom = await evaluate(`(() => {
  const q = (s) => document.querySelectorAll(s).length
  const edgeIds = [...document.querySelectorAll('linearGradient')].map((g) => g.id)
  return {
    title: document.body.innerText.includes('UI primitives (S06)'),
    buttons: q('button'),
    checkboxes: q('[role="checkbox"]'),
    radios: q('[role="radio"]'),
    switches: q('[role="switch"]'),
    proxyBadges: ['HTTP','HTTPS','SOCKS4','SOCKS5'].filter((t) =>
      [...document.querySelectorAll('span')].some((s) => s.textContent.toUpperCase() === t)).length,
    statusDots: q('[role="img"][aria-label="Đang mở"], [role="img"][aria-label="Đã đóng"]'),
    alerts: q('[role="alert"]'),
    skeletons: q('.animate-pulse'),
    browserSvgs: q('svg[aria-label="Chrome"], svg[aria-label="Edge"], svg[aria-label="Cốc Cốc"]'),
    edgeGradientIds: edgeIds,
    edgeGradientUnique: new Set(edgeIds).size === edgeIds.length && edgeIds.length >= 2,
    buttonsWithoutLabel: [...document.querySelectorAll('button')]
      .filter((b) => b.textContent.trim() === '' && !b.getAttribute('aria-label'))
      .map((b) => b.outerHTML.slice(0, 80))
  }
})()`)

// 2. Button loading bấm liên tục không gọi onClick
R.loading = await evaluate(`(() => {
  const btn = document.querySelector('[data-testid="loading-button"]')
  const before = document.querySelector('[data-testid="loading-clicks"]').textContent
  btn.click(); btn.click(); btn.click()
  return {
    disabled: btn.disabled,
    ariaBusy: btn.getAttribute('aria-busy'),
    hasSpinner: !!btn.querySelector('.animate-spin'),
    clicksBefore: before,
    clicksAfter: document.querySelector('[data-testid="loading-clicks"]').textContent
  }
})()`)

// 3. Input error + text dài
R.inputError = await evaluate(`(() => {
  const input = document.querySelector('[data-testid="error-input"]')
  const err = document.getElementById(input.getAttribute('aria-describedby'))
  return {
    ariaInvalid: input.getAttribute('aria-invalid'),
    borderColor: getComputedStyle(input).borderColor,
    errorTextLen: err ? err.textContent.length : 0,
    errorWraps: err ? err.scrollWidth <= err.clientWidth + 1 : false
  }
})()`)

// 4. Textarea gõ thật quá maxLength (CDP insertText)
await evaluate(`document.querySelector('[data-testid="notes-textarea"]').focus()`)
await send('Input.insertText', { text: '12345678901234567890QUA-DAI' })
await sleep(200)
R.textarea = await evaluate(`(() => {
  const ta = document.querySelector('[data-testid="notes-textarea"]')
  return { value: ta.value, length: ta.value.length, maxLength: ta.maxLength,
           counter: ta.closest('div').parentElement.innerText.includes(ta.value.length + '/20') }
})()`)

// 5. Checkbox / Switch / Radio / Segmented đổi trạng thái
R.choices = await evaluate(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const cb = document.querySelector('[role="checkbox"]')
  const cbBefore = cb.getAttribute('aria-checked'); cb.click(); await sleep(80)
  const cbAfter = document.querySelector('[role="checkbox"]').getAttribute('aria-checked')
  const sw = document.querySelector('[role="switch"]:not([disabled])')
  const swBefore = sw.getAttribute('aria-checked'); sw.click(); await sleep(80)
  const swAfter = document.querySelector('[role="switch"]:not([disabled])').getAttribute('aria-checked')
  const radios = document.querySelectorAll('[role="radio"]')
  radios[1].click(); await sleep(80)
  const radioChecked = [...document.querySelectorAll('[role="radio"]')].map((r) => r.getAttribute('aria-checked'))
  return { cbBefore, cbAfter, swBefore, swAfter, radioChecked }
})()`)

// 6. Focus ring bằng Tab thật + shadow primary không mất
await evaluate(`document.body.focus(); window.scrollTo(0,0)`)
let focusInfo = null
for (let i = 0; i < 12 && !focusInfo; i++) {
  await key('Tab', 'Tab', 9)
  focusInfo = await evaluate(`(() => {
    const el = document.activeElement
    if (!el || el === document.body) return null
    const cs = getComputedStyle(el)
    return {
      tag: el.tagName, text: (el.textContent || '').trim().slice(0, 30),
      focusVisible: el.matches(':focus-visible'),
      boxShadow: cs.boxShadow
    }
  })()`)
  if (focusInfo && !focusInfo.focusVisible) focusInfo = null
}
R.focusRing = focusInfo

// Screenshot dark
await evaluate(`window.scrollTo(0,0); document.activeElement?.blur()`)
await sleep(300)
await screenshot('s06-dark.png')

// 7. Modal A + B chồng nhau, Esc, Tab trap, scroll lock, trả focus
await evaluate(`document.querySelector('[data-testid="open-modal-a"]').scrollIntoView(); document.querySelector('[data-testid="open-modal-a"]').focus(); document.querySelector('[data-testid="open-modal-a"]').click()`)
await sleep(400)
R.modalA = await evaluate(`(() => ({
  dialogA: !!document.querySelector('[data-testid="modal-a"]'),
  role: document.querySelector('[data-testid="modal-a"]')?.getAttribute('role'),
  ariaModal: document.querySelector('[data-testid="modal-a"]')?.getAttribute('aria-modal'),
  labelledBy: !!document.getElementById(document.querySelector('[data-testid="modal-a"]')?.getAttribute('aria-labelledby')),
  bodyOverflow: document.body.style.overflow,
  focusInsideA: document.querySelector('[data-testid="modal-a"]')?.contains(document.activeElement),
  focusTestId: document.activeElement?.dataset?.testid ?? document.activeElement?.textContent?.trim().slice(0,20)
}))()`)

await evaluate(`document.querySelector('[data-testid="open-modal-b"]').click()`)
await sleep(400)
R.modalB = await evaluate(`(() => {
  const a = document.querySelector('[data-testid="modal-a"]')
  const b = document.querySelector('[data-testid="modal-b"]')
  return {
    bothOpen: !!a && !!b,
    zA: Number(getComputedStyle(a.parentElement).zIndex),
    zB: Number(getComputedStyle(b.parentElement).zIndex),
    focusInsideB: b.contains(document.activeElement),
    focusTestId: document.activeElement?.dataset?.testid ?? null
  }
})()`)
await screenshot('s06-modal.png')

// Tab xoay vòng trong B
const tabFocus = []
for (let i = 0; i < 8; i++) {
  await key('Tab', 'Tab', 9)
  tabFocus.push(await evaluate(`(() => {
    const b = document.querySelector('[data-testid="modal-b"]')
    return b ? b.contains(document.activeElement) : 'B-closed'
  })()`))
}
await key('Tab', 'Tab', 9, 8) // Shift+Tab
const shiftTabInside = await evaluate(
  `document.querySelector('[data-testid="modal-b"]')?.contains(document.activeElement)`
)
R.tabTrap = { tabInside: tabFocus, shiftTabInside }

// Esc lần 1 chỉ đóng B
await key('Escape', 'Escape', 27)
await sleep(400)
R.afterEsc1 = await evaluate(`(() => ({
  modalA: !!document.querySelector('[data-testid="modal-a"]'),
  modalB: !!document.querySelector('[data-testid="modal-b"]'),
  bodyOverflow: document.body.style.overflow,
  focusTestId: document.activeElement?.dataset?.testid ?? null
}))()`)

// Esc lần 2 đóng A, cuộn lại được, trả focus
await key('Escape', 'Escape', 27)
await sleep(400)
R.afterEsc2 = await evaluate(`(() => ({
  modalA: !!document.querySelector('[data-testid="modal-a"]'),
  modalB: !!document.querySelector('[data-testid="modal-b"]'),
  bodyOverflow: document.body.style.overflow,
  focusTestId: document.activeElement?.dataset?.testid ?? null
}))()`)

// 8. Backdrop: mở A+B, bấm backdrop B chỉ đóng B, backdrop A đóng A
await evaluate(`document.querySelector('[data-testid="open-modal-a"]').click()`)
await sleep(400)
await evaluate(`document.querySelector('[data-testid="open-modal-b"]').click()`)
await sleep(400)
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 8, y: 8, button: 'left', clickCount: 1 })
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 8, y: 8, button: 'left', clickCount: 1 })
await sleep(400)
R.backdropB = await evaluate(`(() => ({
  modalA: !!document.querySelector('[data-testid="modal-a"]'),
  modalB: !!document.querySelector('[data-testid="modal-b"]')
}))()`)
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 8, y: 8, button: 'left', clickCount: 1 })
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 8, y: 8, button: 'left', clickCount: 1 })
await sleep(400)
R.backdropA = await evaluate(`(() => ({
  modalA: !!document.querySelector('[data-testid="modal-a"]'),
  bodyOverflow: document.body.style.overflow
}))()`)

// 8b. Ca bổ sung sau review: shadow/bo góc thật, label, kéo chuột ra nền, bấm đúp, trả focus
const mouse = (type, x, y, clickCount = 1) =>
  send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount })
const openA = `document.querySelector('[data-testid="open-modal-a"]')`
const openB = `document.querySelector('[data-testid="open-modal-b"]')`
R.style = await evaluate(`(() => {
  const cs = (e) => getComputedStyle(e)
  const primary = ${openA}
  const field = document.querySelector('[data-testid="error-input"]')
  return {
    primaryGlow: cs(primary).boxShadow, buttonRadius: cs(primary).borderRadius,
    inputRadius: cs(field).borderRadius, labelLinked: field.labels.length === 1,
    dangerHoverCss: [...document.styleSheets].some((s) => [...s.cssRules].some((r) => r.cssText.includes('color-mix')))
  }
})()`)
await evaluate(`${openA}.focus(); ${openA}.click()`)
await sleep(400)
R.modalStyle = await evaluate(`(() => {
  const a = document.querySelector('[data-testid="modal-a"]')
  return { shadow: getComputedStyle(a).boxShadow, radius: getComputedStyle(a).borderRadius,
           z: getComputedStyle(a.parentElement).zIndex }
})()`)
const boxA = await evaluate(`(() => { const r = document.querySelector('[data-testid="modal-a"]').getBoundingClientRect(); return { x: r.x + 30, y: r.y + 30 } })()`)
await mouse('mousePressed', boxA.x, boxA.y)
await mouse('mouseMoved', 8, 8)
await mouse('mouseReleased', 8, 8)
await sleep(300)
R.dragOutKeepsOpen = await evaluate(`!!document.querySelector('[data-testid="modal-a"]')`)
await evaluate(`${openB}.focus(); ${openB}.click()`)
await sleep(300)
await key('Escape', 'Escape', 27)
await sleep(300)
await mouse('mousePressed', 8, 8)
await mouse('mouseReleased', 8, 8)
await sleep(60)
R.backdropRestoresFocus = await evaluate(`({
  focus: document.activeElement?.dataset?.testid ?? null,
  exitingPointerEvents: document.querySelector('[data-testid="modal-a"]')?.style.pointerEvents ?? 'đã gỡ'
})`)
await sleep(400)

// 9. Theme light + screenshot, rồi trả dark
R.theme = await evaluate(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const darkBg = getComputedStyle(document.body).backgroundColor
  const lightBtn = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Giao diện sáng'))
  lightBtn.click(); await sleep(200)
  const light = { attr: document.documentElement.getAttribute('data-theme'),
                  bg: getComputedStyle(document.body).backgroundColor }
  window.scrollTo(0, 0)
  return { darkBg, light }
})()`)
await sleep(300)
await screenshot('s06-light.png')
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.textContent.includes('Giao diện tối')).click()`)

console.log(JSON.stringify(R, null, 2))
process.exit(0)
