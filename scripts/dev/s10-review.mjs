// Script kiểm tra tạm S10 sau review (không đưa vào build): các ca s10-check.mjs chưa phủ.
// Tự mở app build với thư mục dữ liệu tạm rồi dọn. Cần `npm run build` trước.
// Chạy từ thư mục gốc dự án: node scripts/dev/s10-review.mjs
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const PORT = 9346
const dir = mkdtempSync(join(tmpdir(), 'bm-s10r-'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failures = 0
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!cond) failures++
}

const app = spawn(
  require('electron'),
  [
    resolve('.'),
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${dir}`,
    // Cửa sổ bị cửa sổ khác che thì Chromium ngừng vẽ, hiệu ứng đứng yên → đo sai.
    '--disable-features=CalculateNativeWinOcclusion',
    '--disable-backgrounding-occluded-windows'
  ],
  { stdio: 'ignore' }
)
let locker
try {
  let page
  for (let i = 0; i < 100 && !page; i++) {
    const targets = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      .then((r) => r.json())
      .catch(() => [])
    page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
    if (!page) await sleep(200)
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((res, rej) => {
    ws.onopen = res
    ws.onerror = rej
  })
  let seq = 0
  const pending = new Map()
  ws.onmessage = (msg) => {
    const data = JSON.parse(msg.data)
    pending.get(data.id)?.(data)
    pending.delete(data.id)
  }
  const send = (method, params = {}) =>
    new Promise((res) => {
      pending.set(++seq, res)
      ws.send(JSON.stringify({ id: seq, method, params }))
    })
  const run = async (expression) => {
    const { result } = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    })
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails).slice(0, 500))
    return result.result.value
  }
  const until = async (expression, timeout = 8000) => {
    for (const end = Date.now() + timeout; Date.now() < end; await sleep(50)) {
      if (await run(expression).catch(() => false)) return true
    }
    return false
  }
  const key = async (k, code, vk, modifiers = 0) => {
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk, modifiers })
    }
  }
  const MODAL = `document.querySelector('[data-testid="profile-modal"]')`
  const CARDS = `[...document.querySelectorAll('[data-testid="profile-card"]')]`
  const helpers = `
    window.__btn = (root, text) => [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === text)
    window.__set = (el, v) => {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }; true`
  const reload = async (count) => {
    await send('Page.reload')
    await sleep(300)
    await until(`${CARDS}.length === ${count}`)
    await run(helpers)
    await sleep(500)
  }

  await until(`document.readyState === 'complete' && !!window.api?.profiles`)
  await run(`(async () => {
    await window.api.profiles.create({ name: 'Một', browserId: 'chrome' })
    await window.api.profiles.create({ name: 'Hai', browserId: 'edge' })
  })()`)

  // Lần vẽ đầu không được nháy "Chưa có profile nào" khi thật ra đang tải.
  await send('Page.enable')
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `new MutationObserver(() => {
      if (document.body?.textContent.includes('Chưa có profile nào')) window.__flashed = true
    }).observe(document, { childList: true, subtree: true })`
  })
  await reload(2)
  check('mở app có sẵn profile: không nháy EmptyState', (await run(`!!window.__flashed`)) === false)

  // Hover bằng chuột thật: card nâng lên 2px và có bóng.
  const rect = await run(`(() => { const r = ${CARDS}[0].getBoundingClientRect(); return { x: r.x + 150, y: r.y + 12 } })()`)
  const look = `(() => {
    let el = document.elementFromPoint(${rect.x}, ${rect.y}).closest('.group')
    const s = getComputedStyle(el)
    return { top: el.getBoundingClientRect().top, shadow: s.boxShadow }
  })()`
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 400 })
  await sleep(400)
  const rest = await run(look)
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...rect })
  await sleep(500)
  const hover = await run(look)
  if (process.env.SHOT) {
    const shot = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(process.env.SHOT, Buffer.from(shot.result.data, 'base64'))
  }
  check('hover card: nâng 2px', Math.abs(rest.top - hover.top - 2) < 0.5, `${rest.top} → ${hover.top}`)
  check('hover card: có bóng thật', /\d+px \d+px/.test(hover.shadow) && !/ 0px 0px 0px 0px$/.test(hover.shadow), hover.shadow)

  // Bộ lọc không khớp: chỉ nút Xoá bộ lọc.
  await run(`__set(document.querySelector('main input'), 'zzz')`)
  await until(`document.body.textContent.includes('Không tìm thấy profile phù hợp')`)
  check('không khớp bộ lọc: không hiện "Tạo profile đầu tiên"', (await run(`!!__btn(document, 'Tạo profile đầu tiên')`)) === false)
  await run(`__btn(document, 'Xoá bộ lọc').click()`)
  await until(`${CARDS}.length === 2`)

  // Bấm Mở (LaunchModal chưa có tới S14) rồi Ctrl+N vẫn phải dùng được.
  await run(`__btn(${CARDS}[0], 'Mở').click()`)
  await sleep(400)
  if (await run(`!!document.querySelector('[role="dialog"]')`)) await key('Escape', 'Escape', 27)
  await sleep(300)
  await key('n', 'KeyN', 78, 2)
  check('bấm Mở xong Ctrl+N vẫn mở tạo profile', await until(`!!${MODAL}`, 1500))
  if (!(await run(`!!${MODAL}`))) await run(`__btn(document.querySelector('main'), 'Tạo profile').click()`)
  await until(`!!${MODAL}`)

  // Bàn phím: đóng modal thì focus quay lại đúng nút đã mở nó; mở thì focus ô Tên.
  check('mở modal: focus ô Tên', await until(`document.activeElement === ${MODAL}.querySelector('input')`, 1000))
  await key('Escape', 'Escape', 27)
  await until(`!${MODAL}`)
  await run(`(() => { const b = ${CARDS}[0].querySelector('[aria-label="Sửa profile"]'); b.focus(); b.click() })()`)
  await until(`!!${MODAL}`)
  await sleep(300)
  await key('Escape', 'Escape', 27)
  await until(`!${MODAL}`)
  check('đóng modal: focus về nút Sửa', await run(`document.activeElement?.getAttribute('aria-label') === 'Sửa profile'`))
  await key('n', 'KeyN', 78, 2)
  await until(`!!${MODAL}`)

  // Đóng rồi mở lại ngay khi hiệu ứng đóng chưa xong: form phải trống.
  await run(`__set(${MODAL}.querySelector('input'), 'Dở dang')`)
  await key('Escape', 'Escape', 27)
  await key('n', 'KeyN', 78, 2)
  await sleep(500)
  const left = await run(`${MODAL}?.querySelector('input').value ?? 'modal đóng'`)
  check('đóng rồi mở lại thật nhanh: form trống', left === '', JSON.stringify(left))

  // Esc lúc đang lưu: modal không được đóng trước khi có kết quả.
  const closedWhileSaving = await run(`(async () => {
    const modal = ${MODAL}
    __set(modal.querySelector('input'), 'Ba')
    await Promise.resolve()
    __btn(modal, 'Tạo profile').click()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    for (let i = 0; i < 20; i++) await Promise.resolve()
    return modal.style.pointerEvents === 'none'
  })()`)
  check('Esc khi đang lưu: modal chưa đóng', closedWhileSaving === false)
  check('lưu xong modal đóng + có card mới', await until(`!${MODAL} && ${CARDS}.length === 3`))

  // Xoá bị khoá file mất ~1,5s: card phải khoá nút, không cho sửa/xoá lần 2.
  const target = await run(`window.api.profiles.list().then((l) => l.find((p) => p.name === 'Một'))`)
  const file = join(target.userDataDir, 'locked.txt')
  writeFileSync(file, 'x')
  locker = spawn(
    'powershell',
    ['-NoProfile', '-Command', "$h=[IO.File]::Open($env:BM_LOCK,'Open','ReadWrite','None');'ok';Start-Sleep 60"],
    { env: { ...process.env, BM_LOCK: file }, windowsHide: true }
  )
  await new Promise((res) => locker.stdout.once('data', res))
  const card = `document.querySelector('[data-profile-id="${target.id}"]')`
  await run(`${card}.querySelector('[aria-label="Xoá profile"]').click()`)
  await until(`!!document.querySelector('[data-testid="confirm-dialog"]')`)
  await run(`__btn(document.querySelector('[data-testid="confirm-dialog"]'), 'Xoá').click()`)
  await sleep(500)
  check('đang xoá: mọi nút trên card bị khoá', await run(`[...${card}.querySelectorAll('button')].every((b) => b.disabled)`))
  await until(`!!document.querySelector('[data-toast-type="error"]')`)
  check('xoá thất bại: nút dùng lại được', await until(`[...${card}.querySelectorAll('button')].every((b) => !b.disabled)`, 1000))
  locker.kill()

  // Trình duyệt chưa cài (sửa DB tạm): Mở bị khoá + tooltip, modal tạo có cảnh báo.
  const db = new (require('better-sqlite3'))(join(dir, 'browser-manager.db'))
  db.prepare("UPDATE browsers SET installed = 0, last_checked_at = '2026-01-01T00:00:00.000Z' WHERE id = 'edge'").run()
  db.close()
  await reload(3)
  const open = await run(`(() => {
    const c = ${CARDS}.find((x) => x.querySelector('h3').textContent === 'Hai')
    const b = __btn(c, 'Mở')
    return { disabled: b.disabled, title: b.title }
  })()`)
  check('chưa cài trình duyệt: Mở khoá + tooltip', open.disabled && open.title === 'Trình duyệt chưa được cài đặt', JSON.stringify(open))
  await key('n', 'KeyN', 78, 2)
  await until(`!!${MODAL}`)
  await run(`[...${MODAL}.querySelectorAll('[role="radio"]')].find((r) => r.textContent.includes('Edge')).click()`)
  check('chọn trình duyệt chưa cài: hiện cảnh báo', await until(`${MODAL}.textContent.includes('chưa được cài đặt')`, 1000))
  ws.close()
} finally {
  locker?.kill()
  app.kill()
  await sleep(1000)
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
}
console.log(failures === 0 ? 'S10-REVIEW: ALL PASS' : `S10-REVIEW: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
