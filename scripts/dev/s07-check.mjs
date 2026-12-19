// Script kiểm tra tạm S07 (không đưa vào build): gọi DOM/window.api thật qua CDP.
// Chạy app: electron . --remote-debugging-port=9223
// Rồi: node scripts/dev/s07-check.mjs [main|set-light|verify-light|theme-error|close] [thư mục ảnh]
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

const themeState = () =>
  evaluate(`(async () => ({
    initialTheme: window.api.initialTheme,
    dataTheme: document.documentElement.getAttribute('data-theme'),
    bodyBg: getComputedStyle(document.body).backgroundColor,
    rootBg: getComputedStyle(document.querySelector('#root > div')).backgroundColor,
    settings: await window.api.app.getSettings(),
    toggleLabel: document.querySelector('button[aria-label="Chuyển đổi giao diện Sáng / Tối"]')?.textContent.trim()
  }))()`)

const clickToggleTheme = async () => {
  await evaluate(
    `document.querySelector('button[aria-label="Chuyển đổi giao diện Sáng / Tối"]').click()`
  )
  await sleep(600)
}

await send('Runtime.enable')
await send('Page.enable')
await sleep(1500)

const R = { mode: MODE }

if (MODE === 'set-light') {
  R.before = await themeState()
  if (R.before.settings.theme !== 'light') await clickToggleTheme()
  R.after = await themeState()
} else if (MODE === 'verify-light') {
  // Đọc ngay khi trang vừa lên: initialTheme/data-theme/nền phải là light, không chớp tối.
  R.state = await themeState()
  await screenshot('s07-light-relaunch.png')
  await clickToggleTheme()
  R.restoredDark = await themeState()
} else if (MODE === 'theme-error') {
  R.before = await themeState()
  await clickToggleTheme()
  R.after = await themeState()
  R.console = consoleMessages
} else if (MODE === 'close') {
  R.clicked = await evaluate(`(() => {
    document.querySelector('button[aria-label="Đóng"]').click()
    return true
  })()`)
  await sleep(1000)
} else {
  R.themeBefore = await themeState()
  R.shell = await evaluate(`(async () => {
    const text = document.body.innerText
    const buttons = [...document.querySelectorAll('button')]
    return {
      hasTitleBar: text.includes('Browser Manager'),
      sidebarLabels: buttons.map((b) => b.textContent.trim()).filter(Boolean),
      headerTitle: document.querySelector('h1')?.textContent,
      subtitle: document.querySelector('h1')?.nextElementSibling?.textContent,
      searchPlaceholder: document.querySelector('input')?.placeholder,
      emptyState: text.includes('Chưa có profile nào'),
      statusBar: text.split('\\n').filter((l) => l.includes('profile đang mở') || /^v\\d/.test(l)),
      warningIcons: document.querySelectorAll('button[title="Chưa cài đặt"]').length,
      browsers: await window.api.browsers.list(),
      version: await window.api.app.getVersion()
    }
  })()`)

  // Chọn Edge ở sidebar → tiêu đề header đổi; về Tất cả.
  R.selectBrowser = await evaluate(`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
    const byText = (t) =>
      [...document.querySelectorAll('button')].find((b) => b.textContent.includes(t))
    byText('Microsoft Edge').click()
    await sleep(200)
    const edgeTitle = document.querySelector('h1').textContent
    byText('Tất cả').click()
    await sleep(200)
    return { edgeTitle, backTitle: document.querySelector('h1').textContent }
  })()`)

  // Gõ tiếng Việt qua Input.insertText (đường IME), chờ debounce 150ms.
  await evaluate(`document.querySelector('input').focus()`)
  await send('Input.insertText', { text: 'Việt Nam' })
  await sleep(400)
  R.search = await evaluate(`(() => ({
    value: document.querySelector('input').value,
    subtitle: document.querySelector('h1').nextElementSibling.textContent
  }))()`)
  await evaluate(`(() => {
    const input = document.querySelector('input')
    input.focus()
    input.select()
  })()`)
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 })
  await sleep(300)

  // Segmented + click status bar → filter running.
  R.filter = await evaluate(`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
    const pressed = () =>
      [...document.querySelectorAll('button[aria-pressed="true"]')].map((b) => b.textContent.trim())
    const byText = (t) =>
      [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t)
    byText('Đã đóng').click()
    await sleep(150)
    const closed = pressed()
    ;[...document.querySelectorAll('button')]
      .find((b) => b.textContent.includes('profile đang mở'))
      .click()
    await sleep(150)
    const running = pressed()
    byText('Tất cả').click()
    await sleep(150)
    return { closed, running, all: pressed() }
  })()`)

  // Maximize/restore bằng nút title bar, icon/nhãn đổi theo trạng thái.
  R.maximize = await evaluate(`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
    document.querySelector('button[aria-label="Phóng to"]').click()
    await sleep(500)
    const maximized = {
      isMaximized: await window.api.window.isMaximized(),
      label: document.querySelector('button[aria-label="Khôi phục"]') ? 'Khôi phục' : null
    }
    document.querySelector('button[aria-label="Khôi phục"]').click()
    await sleep(500)
    return {
      maximized,
      restored: {
        isMaximized: await window.api.window.isMaximized(),
        label: document.querySelector('button[aria-label="Phóng to"]') ? 'Phóng to' : null
      }
    }
  })()`)

  // Double-click vùng drag title bar (CDP mouse, clickCount=2).
  const dblClick = async () => {
    for (const type of ['mousePressed', 'mouseReleased', 'mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', {
        type,
        x: 500,
        y: 20,
        button: 'left',
        clickCount: type === 'mousePressed' && R.__dblSecond ? 2 : 1
      })
      R.__dblSecond = !R.__dblSecond
      await sleep(80)
    }
    await sleep(500)
    return evaluate(`window.api.window.isMaximized()`)
  }
  R.doubleClick = { afterFirst: await dblClick(), afterSecond: await dblClick() }
  delete R.__dblSecond
  // Nếu double-click CDP có tác dụng mà đang maximize thì khôi phục.
  if (await evaluate(`window.api.window.isMaximized()`)) {
    await evaluate(`document.querySelector('button[aria-label="Khôi phục"]')?.click()`)
    await sleep(500)
  }

  // Minimize bằng nút, khôi phục qua API (toggle từ minimized → maximized → restore).
  R.minimize = await evaluate(`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
    document.querySelector('button[aria-label="Thu nhỏ"]').click()
    await sleep(500)
    await window.api.window.toggleMaximize()
    await sleep(500)
    const afterToggle = await window.api.window.isMaximized()
    await window.api.window.toggleMaximize()
    await sleep(500)
    return { afterToggle, restored: await window.api.window.isMaximized() }
  })()`)

  // Theme: chụp dark, đổi light chụp, trả về theme ban đầu.
  await screenshot('s07-dark.png')
  await clickToggleTheme()
  R.themeAfterToggle = await themeState()
  await screenshot('s07-light.png')
  await clickToggleTheme()
  R.themeRestored = await themeState()
  R.console = consoleMessages
}

console.log(JSON.stringify(R, null, 2))
ws.close()
process.exit(0)
