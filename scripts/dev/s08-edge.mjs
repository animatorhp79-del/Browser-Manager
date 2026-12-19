// Ca biên S08 thêm khi review. Cần bản dev: npx electron-vite dev -- --remote-debugging-port=<cổng> --user-data-dir=<tạm>
const PORT = Number(process.env.CDP_PORT ?? 9223)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let page
for (let i = 0; i < 80 && !page; i++) {
  try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page') } catch {}
  if (!page) await sleep(250)
}
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let seq = 0
const pending = new Map()
ws.onmessage = (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d); pending.delete(d.id) }
const send = (method, params = {}) => new Promise((r) => { pending.set(++seq, r); ws.send(JSON.stringify({ id: seq, method, params })) })
const run = async (expression) => {
  const r = (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result
  return r.exceptionDetails ? { loi: r.exceptionDetails.exception?.description } : r.result.value
}
for (let i = 0; i < 40 && !(await run('!!window.__bmDev')); i++) await sleep(250)
const R = {}
R.errorMessage = await run(`['constructor','toString','__proto__'].map((code) => window.__bmDev.errorMessage({ code })).concat(
  ['input','settings','constructor'].map((field) => window.__bmDev.errorMessage({ code: 'VALIDATION_ERROR', params: { field } })))`)
// Hiệu ứng đóng: ngay sau khi bấm, hộp còn trong DOM và không nhận bấm; bấm lần 2 không đổi kết quả.
R.dong = await run(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const q = () => document.querySelector('[data-testid="confirm-dialog"]')
  let kq = []
  window.__bmDev.confirm({ title: 'A', confirmText: 'OK-A', danger: true }).then((v) => kq.push(v))
  await sleep(350)
  const ok = [...q().querySelectorAll('button')].find((b) => b.textContent === 'OK-A')
  ok.click(); await sleep(50); const conLai = q()?.style.pointerEvents; ok.click()
  await sleep(400); const daGo = q() === null
  window.__bmDev.confirm({ title: 'B' }).then((v) => kq.push(v)); await sleep(350)
  const moLai = q()?.querySelector('h2').textContent
  const focusB = document.activeElement.textContent
  q().querySelector('button').click(); await sleep(350)
  return { conLai, daGo, moLai, focusB, kq }
})()`)
// Toast nổi trên modal, có bóng, đóng được khi modal đang mở.
R.toastTrenModal = await run(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  ;[...document.querySelectorAll('button')].find((b) => b.textContent === 'Modal test').click()
  await sleep(350); window.__bmDev.pushToast({ type: 'error', title: 'Lỗi khi lưu' }); await sleep(450)
  const t = document.querySelector('[data-toast-type]'); const b = t.querySelector('button').getBoundingClientRect()
  const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
  window.__xy = [b.x + b.width / 2, b.y + b.height / 2]
  return { bam_duoc: t.contains(top), shadow: getComputedStyle(t).boxShadow, radius: getComputedStyle(t).borderRadius, xy: window.__xy }
})()`)
const [x, y] = R.toastTrenModal.xy
for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
await sleep(450)
R.sauKhiDongToast = await run(`({ toast: document.querySelectorAll('[data-toast-type]').length, modalCon: !!document.querySelector('[data-testid="dev-test-modal"]') })`)
await run(`[...document.querySelectorAll('[data-testid="dev-test-modal"] button')].find((b) => b.textContent === 'Huỷ').click()`)
console.log(JSON.stringify(R, null, 2))
if (process.argv[2] === 'close') await Promise.race([run('window.api.window.close()'), sleep(1000)])
process.exit(0)
