// Script kiểm tra tạm S21 bước 0 (không đưa vào build): cửa sổ riêng tư
// phải THẬT SỰ riêng tư ở cả Chrome, Edge, Cốc Cốc (REVIEW D17).
// Cách đo: server 127.0.0.1 tự dựng; mở cửa sổ riêng tư (cờ lấy từ chính
// privateSwitch của app) tới trang đặt cookie, rồi mở cửa sổ thường cùng
// user-data-dir TẠM tới trang đọc cookie → cửa sổ thường không được thấy
// cookie đó. Chạy 3 trình duyệt song song; đóng + xoá thư mục tạm trong finally.
// Chạy: node scripts/dev/s21-private.mjs
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { privateSwitch } from '../../src/shared/private-switch.ts'

const BROWSERS = [
  {
    id: 'chrome',
    name: 'Google Chrome',
    candidates: [
      join(process.env.ProgramFiles ?? '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(process.env['ProgramFiles(x86)'] ?? '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(process.env.LOCALAPPDATA ?? '', 'Google', 'Chrome', 'Application', 'chrome.exe')
    ]
  },
  {
    id: 'edge',
    name: 'Microsoft Edge',
    candidates: [
      join(
        process.env['ProgramFiles(x86)'] ?? '',
        'Microsoft',
        'Edge',
        'Application',
        'msedge.exe'
      ),
      join(process.env.ProgramFiles ?? '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'Edge', 'Application', 'msedge.exe')
    ]
  },
  {
    id: 'coccoc',
    name: 'Cốc Cốc',
    candidates: [
      join(process.env.ProgramFiles ?? '', 'CocCoc', 'Browser', 'Application', 'browser.exe'),
      join(
        process.env['ProgramFiles(x86)'] ?? '',
        'CocCoc',
        'Browser',
        'Application',
        'browser.exe'
      ),
      join(process.env.LOCALAPPDATA ?? '', 'CocCoc', 'Browser', 'Application', 'browser.exe')
    ]
  }
]

let failures = 0
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!cond) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Server ghi lại mọi request: /set đặt cookie, /read chỉ ghi nhận cookie gửi kèm.
const hits = []
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1')
  hits.push({
    browser: url.searchParams.get('b'),
    path: url.pathname,
    cookie: req.headers.cookie ?? ''
  })
  if (url.pathname === '/set') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Set-Cookie': 'bm_private=secret21; Path=/; Max-Age=3600'
    })
    res.end('<title>set</title>da dat cookie')
  } else {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end('<title>read</title>doc cookie')
  }
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const port = server.address().port

async function waitHit(browserId, path, timeoutMs = 45000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    const hit = hits.find((h) => h.browser === browserId && h.path === path)
    if (hit) return hit
    await sleep(250)
  }
  return null
}

function killTree(pid) {
  if (!pid) return
  spawnSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { windowsHide: true })
}

async function testBrowser(browser) {
  const exe = browser.candidates.find((candidate) => candidate && existsSync(candidate))
  check(`${browser.name}: tìm thấy exe`, exe !== undefined, exe ?? 'không có đường dẫn nào tồn tại')
  if (!exe) return
  const flag = privateSwitch(browser.id)
  const dir = mkdtempSync(join(tmpdir(), `bm-s21-private-${browser.id}-`))
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => key.toUpperCase() !== '__COMPAT_LAYER')
  )
  const baseArgs = [
    `--user-data-dir=${dir}`,
    '--profile-directory=Default',
    '--no-first-run',
    '--no-default-browser-check'
  ]
  let main = null
  try {
    // 1) Cửa sổ riêng tư đặt cookie.
    main = spawn(exe, [...baseArgs, flag, `http://127.0.0.1:${port}/set?b=${browser.id}`], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
      env
    })
    const setHit = await waitHit(browser.id, '/set')
    check(`${browser.name}: cửa sổ riêng tư (${flag}) tải trang đặt cookie`, setHit !== null)
    if (!setHit) return
    // Chờ cookie kịp ghi (nếu trình duyệt ghi thật) trước khi mở cửa sổ thường.
    await sleep(2000)
    // 2) Cửa sổ thường cùng user-data-dir đọc cookie.
    const second = spawn(exe, [...baseArgs, `http://127.0.0.1:${port}/read?b=${browser.id}`], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
      env
    })
    second.unref()
    const readHit = await waitHit(browser.id, '/read')
    check(`${browser.name}: cửa sổ thường tải trang đọc cookie`, readHit !== null)
    if (readHit) {
      check(
        `${browser.name}: cookie riêng tư không lộ sang cửa sổ thường`,
        !readHit.cookie.includes('bm_private'),
        readHit.cookie === '' ? 'không có cookie nào' : `cookie: ${readHit.cookie}`
      )
    }
  } finally {
    killTree(main?.pid)
    await sleep(1500)
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        rmSync(dir, { recursive: true, force: true })
        break
      } catch {
        await sleep(1000)
      }
    }
    check(`${browser.name}: thư mục tạm đã xoá`, !existsSync(dir), dir)
  }
}

try {
  await Promise.all(BROWSERS.map((browser) => testBrowser(browser)))
} finally {
  server.close()
}

if (failures === 0) console.log('S21-PRIVATE: ALL PASS')
else {
  console.log(`S21-PRIVATE: ${failures} FAIL`)
  process.exit(1)
}
