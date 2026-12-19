// Script kiểm tra tạm S10 (không đưa vào build): lái UI thật qua CDP
// với --user-data-dir tạm (xem s10-run.ps1). Cần `npm.cmd run build` trước.
import { existsSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PORT = Number(process.env.CDP_PORT ?? 9345)
const MODE = process.argv[2] ?? 'main'
const DATA_DIR = process.argv[3] ?? tmpdir()
const SHOT_DIR = process.argv[4] ?? tmpdir()

let failures = 0
function check(name, cond, detail = '') {
  if (cond) console.log(`PASS ${name} ${detail}`)
  else {
    console.log(`FAIL ${name} ${detail}`)
    failures++
  }
}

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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function waitFor(name, expression, timeout = 8000) {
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
    type: 'keyDown',
    key,
    code,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
    modifiers
  })
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key,
    code,
    windowsVirtualKeyCode: vk,
    modifiers
  })
}
const CTRL = 2

const cardCount = () => evaluate(`document.querySelectorAll('[data-testid="profile-card"]').length`)
const cardNames = () =>
  evaluate(
    `[...document.querySelectorAll('[data-testid="profile-card"] h3')].map((el) => el.textContent)`
  )
const modalOpen = () => evaluate(`!!document.querySelector('[data-testid="profile-modal"]')`)
const apiList = () => evaluate(`window.api.profiles.list()`)

const clickButton = (text, scope = 'document') =>
  evaluate(`(() => {
    const b = [...${scope}.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(text)})
    if (!b) return false
    b.click()
    return true
  })()`)

const setValue = (selector, value) =>
  evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    if (!el) return false
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)})
    el.dispatchEvent(new Event('input', { bubbles: true }))
    return el.value
  })()`)

async function createViaUi({ name, browserLabel, notes, submitByEnter = false }) {
  await pressKey('n', 'KeyN', 78, CTRL)
  await waitFor('modal tạo mở', `!!document.querySelector('[data-testid="profile-modal"]')`)
  await setValue('[data-testid="profile-modal"] input', name)
  if (browserLabel) {
    await evaluate(`(() => {
      const b = [...document.querySelectorAll('[data-testid="profile-modal"] [role="radio"]')]
        .find((x) => x.textContent.includes(${JSON.stringify(browserLabel)}))
      b?.click()
      return !!b
    })()`)
  }
  if (notes !== undefined) await setValue('[data-testid="profile-modal"] textarea', notes)
  if (submitByEnter) {
    const focused = await evaluate(
      `document.activeElement === document.querySelector('[data-testid="profile-modal"] input')`
    )
    check('modal tạo: autofocus ô Tên', focused === true)
    await evaluate(`document.querySelector('[data-testid="profile-modal"] input')?.focus()`)
    await pressKey('Enter', 'Enter', 13)
  } else {
    await clickButton('Tạo profile', `document.querySelector('[data-testid="profile-modal"]')`)
  }
  await waitFor(
    `card ${name} hiện`,
    `[...document.querySelectorAll('[data-testid="profile-card"] h3')].some((el) => el.textContent === ${JSON.stringify(name)})`
  )
  await sleep(300)
}

async function search(text) {
  await setValue('main input[aria-label="Tìm profile"]', text)
  await sleep(450) // debounce 150ms + render
}

await send('Runtime.enable')
await send('Page.enable')
await sleep(1200)

if (MODE === 'main') {
  check(
    '0 profile: EmptyState chưa có profile',
    await evaluate(`document.body.textContent.includes('Chưa có profile nào')`)
  )
  await screenshot('s10-empty-dark.png')

  // Tên toàn dấu cách: lỗi dưới ô Tên, không gọi API.
  await pressKey('n', 'KeyN', 78, CTRL)
  await waitFor('Ctrl+N mở modal tạo', `!!document.querySelector('[data-testid="profile-modal"]')`)
  await setValue('[data-testid="profile-modal"] input', '   ')
  await clickButton('Tạo profile', `document.querySelector('[data-testid="profile-modal"]')`)
  await sleep(400)
  check(
    'tên toàn dấu cách: lỗi dưới ô Tên',
    await evaluate(
      `document.querySelector('[data-testid="profile-modal"]')?.textContent.includes('Tên profile không được để trống')`
    )
  )
  check('tên toàn dấu cách: không gọi API (0 profile)', (await apiList()).length === 0)
  check('modal vẫn mở sau lỗi validation', await modalOpen())

  // Ctrl+N khi modal đang mở: không mở thêm.
  await pressKey('n', 'KeyN', 78, CTRL)
  await sleep(300)
  check(
    'Ctrl+N khi modal mở: vẫn 1 modal',
    (await evaluate(`document.querySelectorAll('[data-testid="profile-modal"]').length`)) === 1
  )
  await pressKey('Escape', 'Escape', 27)
  await waitFor('Esc đóng modal', `!document.querySelector('[data-testid="profile-modal"]')`)

  // Tạo 3 profile 3 browser qua UI.
  await createViaUi({ name: 'Marketing Chrome', notes: 'Chưa phân loại', submitByEnter: true })
  await createViaUi({ name: 'Ấn Độ', browserLabel: 'Microsoft Edge', notes: 'marketing Ấn Độ' })
  const longName = 'Profile tên rất dài '.repeat(4).trim().slice(0, 80)
  await createViaUi({
    name: longName,
    browserLabel: 'Cốc Cốc',
    notes: 'Ghi chú rất dài '.repeat(20).slice(0, 500)
  })
  check('3 card hiện', (await cardCount()) === 3, JSON.stringify(await cardNames()))
  const sidebar = await evaluate(
    `[...document.querySelectorAll('aside button')].map((b) => b.textContent.replace(/\\s+/g, ' ').trim())`
  )
  check(
    'count Sidebar tổng = 3',
    sidebar.some((t) => t.startsWith('Tất cả') && t.endsWith('3')),
    JSON.stringify(sidebar)
  )
  check(
    'count Sidebar mỗi browser = 1',
    ['Google Chrome', 'Microsoft Edge', 'Cốc Cốc'].every((n) =>
      sidebar.some((t) => t.includes(n) && t.endsWith('1'))
    )
  )
  check(
    'subtitle Header = 3 profile được tìm thấy',
    await evaluate(`document.body.textContent.includes('3 profile được tìm thấy')`)
  )
  const truncate = await evaluate(`(() => {
    const h = [...document.querySelectorAll('[data-testid="profile-card"] h3')]
      .find((el) => el.textContent.length > 40)
    return h ? { truncated: h.scrollWidth > h.clientWidth, title: h.title === h.textContent } : null
  })()`)
  check(
    'tên dài truncate + title đầy đủ',
    truncate?.truncated === true && truncate?.title === true,
    JSON.stringify(truncate)
  )
  await screenshot('s10-grid-dark.png')

  // Tìm kiếm có dấu / không dấu / ký tự %.
  await search('marketing')
  check('tìm "marketing" ra 2', (await cardCount()) === 2, JSON.stringify(await cardNames()))
  await search('chưa')
  check('tìm "chưa" (có dấu) ra 1', (await cardCount()) === 1, JSON.stringify(await cardNames()))
  await search('chua')
  check('tìm "chua" (không dấu) ra 1', (await cardCount()) === 1)
  await search('an do')
  check('tìm "an do" ra "Ấn Độ"', JSON.stringify(await cardNames()) === JSON.stringify(['Ấn Độ']))
  await search('%')
  check('tìm "%" không ra tất cả (0 card)', (await cardCount()) === 0)
  check(
    'EmptyState filter không khớp',
    await evaluate(`document.body.textContent.includes('Không tìm thấy profile phù hợp')`)
  )
  await clickButton('Xoá bộ lọc')
  await sleep(500)
  check('Xoá bộ lọc: lại 3 card', (await cardCount()) === 3)

  // Sửa ghi chú Ấn Độ -> card cập nhật; browser khoá khi edit.
  await evaluate(`(() => {
    const card = [...document.querySelectorAll('[data-testid="profile-card"]')]
      .find((c) => c.querySelector('h3')?.textContent === 'Ấn Độ')
    card?.querySelector('button[aria-label="Sửa profile"]')?.click()
    return !!card
  })()`)
  await waitFor('modal sửa mở', `!!document.querySelector('[data-testid="profile-modal"]')`)
  const locked = await evaluate(`(() => {
    const radios = [...document.querySelectorAll('[data-testid="profile-modal"] [role="radio"]')]
    const group = document.querySelector('[data-testid="profile-modal"] [role="radiogroup"]')
    return { allDisabled: radios.every((r) => r.disabled), tooltip: group?.title }
  })()`)
  check(
    'edit: RadioCard browser khoá + tooltip',
    locked.allDisabled === true && locked.tooltip === 'Không thể đổi trình duyệt sau khi tạo',
    JSON.stringify(locked)
  )
  await setValue('[data-testid="profile-modal"] textarea', 'Ghi chú đã sửa')
  await clickButton('Lưu thay đổi', `document.querySelector('[data-testid="profile-modal"]')`)
  await waitFor(
    'card cập nhật ghi chú',
    `[...document.querySelectorAll('[data-testid="profile-card"]')].some((c) => c.textContent.includes('Ghi chú đã sửa'))`
  )
  check('sửa ghi chú: card cập nhật', true)

  // Sửa A đóng, mở tạo mới: form trống.
  await evaluate(`(() => {
    const card = [...document.querySelectorAll('[data-testid="profile-card"]')]
      .find((c) => c.querySelector('h3')?.textContent === 'Ấn Độ')
    card?.querySelector('button[aria-label="Sửa profile"]')?.click()
  })()`)
  await waitFor('modal sửa A mở lại', `!!document.querySelector('[data-testid="profile-modal"]')`)
  await pressKey('Escape', 'Escape', 27)
  await waitFor('đóng modal sửa A', `!document.querySelector('[data-testid="profile-modal"]')`)
  await pressKey('n', 'KeyN', 78, CTRL)
  await waitFor('modal tạo mới mở', `!!document.querySelector('[data-testid="profile-modal"]')`)
  const fresh = await evaluate(`(() => ({
    name: document.querySelector('[data-testid="profile-modal"] input')?.value,
    notes: document.querySelector('[data-testid="profile-modal"] textarea')?.value
  }))()`)
  check(
    'mở tạo mới sau sửa A: form trống',
    fresh.name === '' && fresh.notes === '',
    JSON.stringify(fresh)
  )

  // Bấm Lưu 2 lần thật nhanh: chỉ tạo 1 profile.
  await setValue('[data-testid="profile-modal"] input', 'DupTest')
  await evaluate(`(() => {
    const b = [...document.querySelectorAll('[data-testid="profile-modal"] button')]
      .find((x) => x.textContent.trim() === 'Tạo profile')
    b.click(); b.click()
  })()`)
  await waitFor(
    'card DupTest hiện',
    `[...document.querySelectorAll('[data-testid="profile-card"] h3')].some((el) => el.textContent === 'DupTest')`
  )
  await sleep(600)
  const dupCount = (await apiList()).filter((p) => p.name === 'DupTest').length
  check('bấm Lưu 2 lần nhanh: chỉ 1 profile', dupCount === 1, `count=${dupCount}`)

  // Xoá: Esc ở confirm thì profile còn; xác nhận thì biến mất + thư mục xoá.
  const dup = (await apiList()).find((p) => p.name === 'DupTest')
  await evaluate(`(() => {
    const card = document.querySelector('[data-profile-id="${dup.id}"]')
    card?.querySelector('button[aria-label="Xoá profile"]')?.click()
  })()`)
  await waitFor('confirm xoá mở', `!!document.querySelector('[data-testid="confirm-dialog"]')`)
  check(
    'confirm xoá đúng tiêu đề + mô tả',
    await evaluate(`(() => {
      const t = document.querySelector('[data-testid="confirm-dialog"]')?.textContent ?? ''
      return t.includes('Xoá profile "DupTest"?') && t.includes('cookie, lịch sử, đăng nhập')
    })()`)
  )
  await pressKey('Escape', 'Escape', 27)
  await sleep(500)
  check(
    'Esc ở confirm: profile còn nguyên',
    (await apiList()).some((p) => p.id === dup.id)
  )
  await evaluate(`(() => {
    const card = document.querySelector('[data-profile-id="${dup.id}"]')
    card?.querySelector('button[aria-label="Xoá profile"]')?.click()
  })()`)
  await waitFor('confirm xoá mở lại', `!!document.querySelector('[data-testid="confirm-dialog"]')`)
  await clickButton('Xoá', `document.querySelector('[data-testid="confirm-dialog"]')`)
  await waitFor('card DupTest biến mất', `!document.querySelector('[data-profile-id="${dup.id}"]')`)
  await sleep(400)
  check('xoá xong: thư mục profile bị xoá', !existsSync(dup.userDataDir), dup.userDataDir)
  check(
    'toast warning Đã xoá profile',
    await evaluate(
      `[...document.querySelectorAll('[data-toast-type="warning"]')].some((el) => el.textContent.includes('Đã xoá profile'))`
    )
  )

  // 30 profile hiển thị ổn.
  await evaluate(`(async () => {
    for (let i = 1; i <= 27; i++) {
      await window.api.profiles.create({ name: 'Bulk ' + String(i).padStart(2, '0'), browserId: 'chrome' })
    }
    return true
  })()`)
  await send('Page.reload', { ignoreCache: true })
  await waitFor(
    '30 card sau reload',
    `document.querySelectorAll('[data-testid="profile-card"]').length === 30`,
    15000
  )
  check('30 profile hiển thị', (await cardCount()) === 30)
  await screenshot('s10-30-dark.png')

  // Light theme.
  await evaluate(
    `document.querySelector('button[title="Chuyển đổi giao diện Sáng / Tối"]')?.click()`
  )
  await sleep(600)
  check(
    'đổi sang light',
    await evaluate(`document.documentElement.getAttribute('data-theme') === 'light'`)
  )
  await screenshot('s10-30-light.png')
  await evaluate(
    `document.querySelector('button[title="Chuyển đổi giao diện Sáng / Tối"]')?.click()`
  )
  await sleep(600)

  // Còn 1 profile.
  await evaluate(`(async () => {
    const list = await window.api.profiles.list()
    for (const p of list) {
      if (p.name !== 'Marketing Chrome') await window.api.profiles.delete(p.id)
    }
    return true
  })()`)
  await send('Page.reload', { ignoreCache: true })
  await waitFor(
    '1 card sau reload',
    `document.querySelectorAll('[data-testid="profile-card"]').length === 1`,
    15000
  )
  check(
    '1 profile hiển thị',
    JSON.stringify(await cardNames()) === JSON.stringify(['Marketing Chrome'])
  )
  const remaining = (await apiList())[0]
  writeFileSync(join(DATA_DIR, 's10-state.json'), JSON.stringify({ lockProfile: remaining }))
}

if (MODE === 'locked') {
  const state = JSON.parse(
    await evaluate(`window.api.profiles.list().then((l) => JSON.stringify(l[0]))`)
  )
  await evaluate(`(() => {
    const card = document.querySelector('[data-profile-id="${state.id}"]')
    card?.querySelector('button[aria-label="Xoá profile"]')?.click()
  })()`)
  await waitFor(
    'confirm xoá (khoá file) mở',
    `!!document.querySelector('[data-testid="confirm-dialog"]')`
  )
  await clickButton('Xoá', `document.querySelector('[data-testid="confirm-dialog"]')`)
  await waitFor(
    'toast lỗi khi xoá thất bại',
    `[...document.querySelectorAll('[data-toast-type="error"]')].length > 0`,
    15000
  )
  const toastText = await evaluate(
    `[...document.querySelectorAll('[data-toast-type="error"]')].map((el) => el.textContent).join(' | ')`
  )
  check('xoá thất bại: toast lỗi tiếng Việt', /quyền|thư mục/i.test(toastText), toastText)
  check('xoá thất bại: card KHÔNG biến mất', (await cardCount()) === 1)
  check('xoá thất bại: record DB còn', (await apiList()).length === 1)
}

if (MODE === 'cleanup') {
  const list = await apiList()
  check('cleanup: còn 1 profile trước khi xoá', list.length === 1)
  const target = list[0]
  await evaluate(`(() => {
    const card = document.querySelector('[data-profile-id="${target.id}"]')
    card?.querySelector('button[aria-label="Xoá profile"]')?.click()
  })()`)
  await waitFor(
    'confirm xoá cleanup mở',
    `!!document.querySelector('[data-testid="confirm-dialog"]')`
  )
  await clickButton('Xoá', `document.querySelector('[data-testid="confirm-dialog"]')`)
  await waitFor(
    '0 card sau cleanup',
    `document.querySelectorAll('[data-testid="profile-card"]').length === 0`
  )
  await sleep(400)
  check(
    'cleanup: EmptyState chưa có profile',
    await evaluate(`document.body.textContent.includes('Chưa có profile nào')`)
  )
  check('cleanup: thư mục đã xoá', !existsSync(target.userDataDir))
  check('cleanup: DB 0 profile', (await apiList()).length === 0)
}

const realErrors = consoleErrors.filter((t) => !t.includes('Chưa triển khai'))
check('không có console error lạ', realErrors.length === 0, realErrors.join(' | ').slice(0, 300))

console.log(failures === 0 ? `S10-CHECK ${MODE}: ALL PASS` : `S10-CHECK ${MODE}: ${failures} FAIL`)
ws.close()
process.exit(failures === 0 ? 0 : 1)
