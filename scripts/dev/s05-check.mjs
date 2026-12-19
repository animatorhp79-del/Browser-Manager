// Script kiểm tra tạm S05 (không đưa vào build): gọi window.api thật trong renderer qua CDP.
const mode = process.argv[2] ?? 'main'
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

await send('Runtime.enable')

if (mode === 'close-early') {
  // Đóng cửa sổ ngay khi renderer vừa lên (detect khởi động có thể còn chạy).
  // Không chờ invoke trả về: cửa sổ đóng trước khi promise resolve.
  void evaluate(`window.api.window.close(); 'close-called'`)
  await new Promise((r) => setTimeout(r, 1500))
  console.log(JSON.stringify({ mode, closeResult: 'close-called' }))
  process.exit(0)
}

const results = {}
results.domHasDetectorTitle = await evaluate(
  `document.body.innerText.includes('Kiểm tra trình duyệt')`
)
results.list = await evaluate(`window.api.browsers.list()`)
results.detectTwice = await evaluate(`(async () => {
  const [a, b] = await Promise.all([window.api.browsers.detect(), window.api.browsers.detect()])
  const c = await window.api.browsers.detect()
  const l = await window.api.browsers.list()
  return {
    a: a.map((x) => x.id + ':' + x.installed),
    sameAB: JSON.stringify(a) === JSON.stringify(b),
    thirdLen: c.length,
    listLen: l.length,
    ids: l.map((x) => x.id)
  }
})()`)
results.setSettingsBlue = await evaluate(
  `window.api.app.setSettings({ theme: 'blue' }).then(() => ({ ok: true }), (e) => ({ ok: false, name: e.name, code: e.code, params: e.params }))`
)
results.setSettingsUnknownKey = await evaluate(
  `window.api.app.setSettings({ foo: 1 }).then(() => ({ ok: true }), (e) => ({ ok: false, code: e.code, params: e.params }))`
)
results.settingsRoundTrip = await evaluate(`(async () => {
  const before = await window.api.app.getSettings()
  const light = await window.api.app.setSettings({ theme: 'light' })
  const after = await window.api.app.getSettings()
  const back = await window.api.app.setSettings({ theme: before.theme })
  return { before, light, after, back }
})()`)
results.onUnknownChannel = await evaluate(`(() => {
  try {
    window.api.on('abc', () => {})
    return { threw: false }
  } catch (e) {
    return { threw: true, name: e.name, message: e.message, code: e.code, params: e.params }
  }
})()`)
results.onUnsubscribe = await evaluate(`(() => {
  window.__maxEvents = []
  const off = window.api.on('window:maximized-changed', (p) => window.__maxEvents.push(p.isMaximized))
  window.__offMax = off
  return typeof off
})()`)
results.profilesList = await evaluate(
  `window.api.profiles.list().then(() => ({ ok: true }), (e) => ({ ok: false, name: e.name, code: e.code, params: e.params }))`
)
results.proxiesList = await evaluate(
  `window.api.proxies.list().then(() => ({ ok: true }), (e) => ({ ok: false, code: e.code, params: e.params }))`
)
results.version = await evaluate(`window.api.app.getVersion()`)
results.windowFlow = await evaluate(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const before = await window.api.window.isMaximized()
  await window.api.window.toggleMaximize()
  await sleep(600)
  const maximized = await window.api.window.isMaximized()
  await window.api.window.toggleMaximize()
  await sleep(600)
  const restored = await window.api.window.isMaximized()
  await window.api.window.minimize()
  await sleep(600)
  const afterMinimizeCall = 'minimize-call-ok'
  await window.api.window.toggleMaximize()
  await sleep(600)
  const afterToggleFromMinimized = await window.api.window.isMaximized()
  if (afterToggleFromMinimized) {
    await window.api.window.toggleMaximize()
    await sleep(600)
  }
  return { before, maximized, restored, afterMinimizeCall, afterToggleFromMinimized, maxEvents: window.__maxEvents }
})()`)
results.domShowsChrome = await evaluate(`document.body.innerText.includes('chrome')`)

console.log(JSON.stringify(results, null, 2))
ws.close()
process.exit(0)
