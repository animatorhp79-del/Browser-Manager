// Ca biên S07 thêm khi review. Cần app chạy với: electron . --remote-debugging-port=9223 --inspect=9230 --user-data-dir=<thư mục tạm>
// Can thiệp main qua inspector nên KHÔNG chạy với dữ liệu thật.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function connect(port) {
  for (let i = 0; i < 40; i++) {
    try {
      const t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.webSocketDebuggerUrl)
      if (t) {
        const ws = new WebSocket(t.webSocketDebuggerUrl)
        await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
        let seq = 0
        const pending = new Map()
        ws.onmessage = (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d); pending.delete(d.id) }
        const send = (method, params = {}) => new Promise((r) => { pending.set(++seq, r); ws.send(JSON.stringify({ id: seq, method, params })) })
        const run = async (expression) => {
          const r = (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, includeCommandLineAPI: true })).result
          return r.exceptionDetails ? { loi: r.exceptionDetails.exception?.description } : r.result.value
        }
        return { send, run }
      }
    } catch {}
    await sleep(250)
  }
  throw new Error('Không kết nối được cổng ' + port)
}
const ui = await connect(Number(process.env.CDP_PORT ?? 9223))
const main = await connect(Number(process.env.INSPECT_PORT ?? 9230))
await sleep(5000) // chờ lượt dò trình duyệt lúc khởi động xong
const R = {}
const fake = (checked) => main.run(`(() => {
  const { BrowserWindow } = process.mainModule.require('electron')
  const mk = (id, displayName, installed) => ({ id, displayName, installed, exePath: null, version: null, lastCheckedAt: ${checked} })
  BrowserWindow.getAllWindows()[0].webContents.send('browsers:updated', [mk('chrome','Google Chrome',false), mk('edge','Microsoft Edge',true), mk('coccoc','Cốc Cốc',false)])
  return true
})()`)
const warn = () => ui.run(`({ sidebar: document.querySelectorAll('button[title="Chưa cài đặt"]').length, status: document.body.innerText.split('\\n').filter((l) => l.includes('chưa cài đặt')) })`)
R.send = await fake('null'); await sleep(150); R.chuaDo = await warn()
await fake(`'2026-12-19T00:00:00.000Z'`); await sleep(150); R.thieu2 = await warn()
const theme = () => ui.run(`({ dom: document.documentElement.getAttribute('data-theme') ?? 'dark', label: document.querySelector('button[aria-label^="Chuyển đổi giao diện"]').textContent.trim() })`)
const click = `document.querySelector('button[aria-label^="Chuyển đổi giao diện"]').click()`
R.themeDau = await theme()
R.handler = await main.run(`(() => {
  const { ipcMain } = process.mainModule.require('electron')
  ipcMain.removeHandler('app:set-settings')
  ipcMain.handle('app:set-settings', async () => { await new Promise((r) => setTimeout(r, 400)); return { ok: false, error: { code: 'UNKNOWN' } } })
  return true
})()`)
await ui.run(click); R.loi1_ngay = await theme(); await sleep(700); R.loi1_sau = await theme()
await ui.run(click); await sleep(100); await ui.run(click); await sleep(900); R.loi2LanLienTiep = await theme()
await ui.run('document.body.focus()')
for (let i = 0; i < 3; i++) {
  for (const type of ['keyDown', 'keyUp']) await ui.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
}
await sleep(300)
R.focusNutDong = await ui.run(`({ nut: document.activeElement.getAttribute('aria-label'), ring: getComputedStyle(document.activeElement).boxShadow })`)
console.log(JSON.stringify(R, null, 2))
process.exit(0)
