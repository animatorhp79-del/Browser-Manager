// Script kiểm tra tạm S09 (không đưa vào build): gọi window.api.profiles thật qua CDP.
// Chạy qua scripts/dev/s09-run.ps1 (app build + --user-data-dir tạm), hoặc tay:
//   electron . --remote-debugging-port=9344 --user-data-dir=<tạm>
//   node scripts/dev/s09-check.mjs main <userDataDir>
//   node scripts/dev/s09-check.mjs call-delete <profileId>
//   node scripts/dev/s09-check.mjs list
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const PORT = Number(process.env.CDP_PORT ?? 9344)
const MODE = process.argv[2] ?? 'main'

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
  if (res.result?.exceptionDetails) {
    throw new Error(JSON.stringify(res.result.exceptionDetails).slice(0, 1000))
  }
  return res.result?.result?.value
}

// Target CDP xuất hiện trước khi trang + preload nạp xong: chờ window.api, nếu không
// lệnh đầu tiên sẽ ném TypeError (không có code) và kéo theo hàng loạt ca FAIL giả.
let apiReady = false
for (let i = 0; i < 100 && !apiReady; i++) {
  apiReady = await evaluate(`document.readyState === 'complete' && !!window.api?.profiles`).catch(() => false)
  if (!apiReady) await new Promise((r) => setTimeout(r, 100))
}
if (!apiReady) throw new Error('window.api không sẵn sàng sau 10s')

let failures = 0
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!cond) failures++
}

if (MODE === 'call-delete') {
  const id = process.argv[3]
  const result = await evaluate(`(async () => {
    try { await window.api.profiles.delete(${JSON.stringify(id)}); return { ok: true } }
    catch (e) { return { ok: false, code: e.code, params: e.params } }
  })()`)
  console.log(JSON.stringify(result))
  ws.close()
  process.exit(0)
}

if (MODE === 'list') {
  const list = await evaluate(`window.api.profiles.list()`)
  console.log(JSON.stringify(list))
  ws.close()
  process.exit(0)
}

// MODE main: toàn bộ ca trong renderer + kiểm tra file trên đĩa.
const userDataDir = process.argv[3]
if (!userDataDir) throw new Error('Thiếu tham số userDataDir')

// Tạo trước để kiểm tra thư mục + Preferences trên đĩa khi profile còn tồn tại.
const created = await evaluate(`(async () => {
  try {
    const data = await window.api.profiles.create({
      name: 'Test 1', browserId: 'chrome', notes: 'abc', blockLocationDefault: true
    })
    return { ok: true, data }
  } catch (e) { return { ok: false, code: e.code, params: e.params } }
})()`)
const p = created.data
check('create trả Profile', created.ok && !!p?.id, JSON.stringify(created).slice(0, 200))
check('createdAt dạng ISO Z', typeof p?.createdAt === 'string' && p.createdAt.endsWith('Z'), p?.createdAt)
check(
  'userDataDir = profiles/chrome/<uuid>',
  !!p && p.userDataDir === join(userDataDir, 'profiles', 'chrome', p.id),
  p?.userDataDir
)
check('thư mục profile tồn tại trên đĩa', !!p && existsSync(p.userDataDir))
let geoValue = null
try {
  const prefs = JSON.parse(readFileSync(join(p.userDataDir, 'Default', 'Preferences'), 'utf8'))
  geoValue = prefs?.profile?.default_content_setting_values?.geolocation
} catch {}
check('Default/Preferences có geolocation=2 khi blockLocationDefault', geoValue === 2, `geolocation=${geoValue}`)

const out = await evaluate(`(async () => {
  const api = window.api.profiles
  const testId = ${JSON.stringify(p?.id)}
  const call = async (fn) => {
    try { return { ok: true, data: await fn() } }
    catch (e) { return { ok: false, code: e.code, params: e.params } }
  }
  const r = {}
  r.emptyName = await call(() => api.create({ name: '', browserId: 'chrome' }))
  r.nameNumber = await call(() => api.create({ name: 123, browserId: 'chrome' }))
  r.firefox = await call(() => api.create({ name: 'X', browserId: 'firefox' }))
  r.badProxy = await call(() => api.create({ name: 'X', browserId: 'chrome', proxyId: 'khong-ton-tai' }))
  r.emoji = await call(() => api.create({ name: 'Công việc 🚀', browserId: 'edge' }))
  r.emojiRead = r.emoji.ok ? await call(() => api.get(r.emoji.data.id)) : null
  r.searchNoAccent = await call(() => api.list({ search: 'cong viec' }))
  await new Promise((res) => setTimeout(res, 1100))
  r.updated = await call(() => api.update(testId, { notes: 'ghi chú mới' }))
  r.updateMissing = await call(() => api.update('khong-ton-tai', { notes: 'x' }))
  r.updateBrowser = await call(() => api.update(testId, { browserId: 'edge' }))
  r.updateBadProxy = await call(() => api.update(testId, { proxyId: 'khong-ton-tai' }))
  r.deleteMissing = await call(() => api.delete('khong-ton-tai'))
  r.getMissing = await call(() => api.get('khong-ton-tai'))
  r.listAll = await call(() => api.list())
  r.listChrome = await call(() => api.list({ browserId: 'chrome' }))
  r.listBadBrowser = await call(() => api.list({ browserId: 'firefox' }))
  r.launchStub = await call(() => api.launch({ profileId: 'x', incognito: false, blockLocation: true }))
  r.deleted = await call(() => api.delete(testId))
  r.getAfterDelete = await call(() => api.get(testId))
  if (r.emoji.ok) await call(() => api.delete(r.emoji.data.id))
  // Hai profile giữ lại cho ca khoá file + user_data_dir ngoài profiles (s09-run.ps1).
  r.lockProfile = await call(() => api.create({ name: 'Lock Test', browserId: 'chrome' }))
  r.outsideProfile = await call(() => api.create({ name: 'Outside Test', browserId: 'chrome' }))
  return r
})()`)

check('create name rỗng → VALIDATION_ERROR field name',
  !out.emptyName.ok && out.emptyName.code === 'VALIDATION_ERROR' && out.emptyName.params?.field === 'name',
  JSON.stringify(out.emptyName))
check('create name:123 → VALIDATION_ERROR field name',
  !out.nameNumber.ok && out.nameNumber.code === 'VALIDATION_ERROR' && out.nameNumber.params?.field === 'name',
  JSON.stringify(out.nameNumber))
check("create browserId 'firefox' → VALIDATION_ERROR field browserId",
  !out.firefox.ok && out.firefox.code === 'VALIDATION_ERROR' && out.firefox.params?.field === 'browserId',
  JSON.stringify(out.firefox))
check('create proxyId không tồn tại → PROXY_NOT_FOUND',
  !out.badProxy.ok && out.badProxy.code === 'PROXY_NOT_FOUND', JSON.stringify(out.badProxy))
check("tên 'Công việc 🚀' lưu/đọc đúng",
  out.emojiRead?.ok && out.emojiRead.data?.name === 'Công việc 🚀', out.emojiRead?.data?.name)
check("list search 'cong viec' khớp 'Công việc'",
  out.searchNoAccent?.ok && out.searchNoAccent.data.some((x) => x.name === 'Công việc 🚀'))
check('update notes đổi notes + updatedAt',
  out.updated?.ok && out.updated.data.notes === 'ghi chú mới' &&
    out.updated.data.updatedAt > p.createdAt && out.updated.data.updatedAt.endsWith('Z'),
  `${p?.createdAt} -> ${out.updated?.data?.updatedAt}`)
check('update id lạ → PROFILE_NOT_FOUND',
  !out.updateMissing.ok && out.updateMissing.code === 'PROFILE_NOT_FOUND', JSON.stringify(out.updateMissing))
check('update browserId → VALIDATION_ERROR field browserId',
  !out.updateBrowser?.ok && out.updateBrowser.code === 'VALIDATION_ERROR' &&
    out.updateBrowser.params?.field === 'browserId', JSON.stringify(out.updateBrowser))
check('update proxyId không tồn tại → PROXY_NOT_FOUND',
  !out.updateBadProxy?.ok && out.updateBadProxy.code === 'PROXY_NOT_FOUND', JSON.stringify(out.updateBadProxy))
check('delete id lạ → PROFILE_NOT_FOUND',
  !out.deleteMissing.ok && out.deleteMissing.code === 'PROFILE_NOT_FOUND', JSON.stringify(out.deleteMissing))
check('get id lạ → null', out.getMissing.ok && out.getMissing.data === null)
check('list() chứa cả 2 profile', out.listAll?.ok && out.listAll.data.length === 2,
  `length=${out.listAll?.data?.length}`)
check('list({browserId:chrome}) chỉ chrome',
  out.listChrome?.ok && out.listChrome.data.length === 1 && out.listChrome.data[0].browserId === 'chrome')
check("list({browserId:'firefox'}) → VALIDATION_ERROR field browserId",
  !out.listBadBrowser.ok && out.listBadBrowser.code === 'VALIDATION_ERROR' &&
    out.listBadBrowser.params?.field === 'browserId', JSON.stringify(out.listBadBrowser))
check('launch vẫn stub UNKNOWN (S14)', !out.launchStub.ok && out.launchStub.code === 'UNKNOWN',
  JSON.stringify(out.launchStub))
check('delete Test 1 ok, get lại null', out.deleted?.ok && out.getAfterDelete?.data === null)
check('thư mục Test 1 đã biến mất', !!p && !existsSync(p.userDataDir), p?.userDataDir)
check('lockProfile + outsideProfile tạo ok', out.lockProfile?.ok && out.outsideProfile?.ok)
writeFileSync(
  join(userDataDir, 's09-state.json'),
  JSON.stringify({ lockProfile: out.lockProfile.data, outsideProfile: out.outsideProfile.data }, null, 2)
)

console.log(failures === 0 ? 'S09-MAIN: ALL PASS' : `S09-MAIN: ${failures} FAIL`)
ws.close()
process.exit(failures === 0 ? 0 : 1)
