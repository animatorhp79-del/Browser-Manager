import { execFile } from 'child_process'
import { existsSync, readdirSync } from 'fs'
import { dirname } from 'path'
import { BROWSER_IDS, type BrowserId, type BrowserInfo } from '@shared/types'
import * as browsersRepo from '../db/repos/browsers.repo'
import * as log from '../utils/log'

const DISPLAY_NAMES: Record<BrowserId, string> = {
  chrome: 'Google Chrome',
  edge: 'Microsoft Edge',
  coccoc: 'Cốc Cốc'
}

const EXE_NAMES: Record<BrowserId, string> = {
  chrome: 'chrome.exe',
  edge: 'msedge.exe',
  coccoc: 'browser.exe'
}

/** Đường dẫn kiểm tra theo thứ tự ưu tiên (SPEC 6.1). */
export const BROWSER_PATHS: Record<BrowserId, string[]> = {
  chrome: [
    '%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe',
    '%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe',
    '%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe'
  ],
  edge: [
    '%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe',
    '%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe'
  ],
  coccoc: [
    '%ProgramFiles%\\CocCoc\\Browser\\Application\\browser.exe',
    '%ProgramFiles(x86)%\\CocCoc\\Browser\\Application\\browser.exe',
    '%LOCALAPPDATA%\\CocCoc\\Browser\\Application\\browser.exe'
  ]
}

/** Expand %VAR% bằng process.env (không phân biệt hoa thường); biến thiếu → null. */
function expandEnv(value: string): string | null {
  let missing = false
  const expanded = value.replace(/%([^%]+)%/g, (_match, name: string) => {
    const direct = process.env[name]
    if (direct !== undefined) return direct
    const key = Object.keys(process.env).find((k) => k.toLowerCase() === name.toLowerCase())
    const found = key ? process.env[key] : undefined
    if (found === undefined) {
      missing = true
      return ''
    }
    return found
  })
  return missing ? null : expanded
}

function findByPaths(id: BrowserId): string | null {
  for (const candidate of BROWSER_PATHS[id]) {
    const expanded = expandEnv(candidate)
    if (expanded && existsSync(expanded)) return expanded
  }
  return null
}

/**
 * Fallback registry (REVIEW D9 — KHÔNG dùng reg.exe, nhãn "(Default)" bị dịch
 * theo ngôn ngữ Windows): một lần PowerShell cho cả 3 exe, trả mọi giá trị
 * HKLM rồi HKCU dạng JSON. Trả null khi KHÔNG đọc được registry (timeout, lỗi) —
 * khác với {} là đọc được nhưng không thấy.
 */
async function findByRegistry(
  ids: BrowserId[]
): Promise<Partial<Record<BrowserId, string>> | null> {
  if (ids.length === 0) return {}
  const exeMap = ids.map((id) => `${id}='${EXE_NAMES[id]}'`).join(';')
  const idList = ids.map((id) => `'${id}'`).join(',')
  const script = [
    '[Console]::OutputEncoding=[Text.Encoding]::UTF8;',
    `$exes=@{${exeMap}};`,
    '$result=[ordered]@{};',
    `foreach($id in @(${idList})){`,
    '  $exe=$exes[$id]; $vals=@();',
    "  foreach($root in @('HKLM:','HKCU:')){",
    '    $p="$root\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\$exe";',
    "    $v=(Get-ItemProperty -LiteralPath $p -ErrorAction SilentlyContinue).'(default)';",
    '    if($v){ $vals+=[string]$v }',
    '  }',
    '  $result[$id]=$vals',
    '}',
    '$result | ConvertTo-Json -Compress'
  ].join(' ')

  const stdout = await new Promise<string>((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { timeout: 3000, windowsHide: true },
      (err, out) => {
        if (err) {
          log.warn('[detector] Đọc registry bằng PowerShell lỗi:', err.message)
          resolve('')
          return
        }
        resolve(out)
      }
    )
  })
  if (!stdout.trim()) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(stdout.trim())
  } catch {
    log.warn('[detector] Output registry không phải JSON, bỏ qua fallback.')
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null

  const found: Partial<Record<BrowserId, string>> = {}
  for (const id of ids) {
    const exePath = pickRegistryPath(id, (parsed as Record<string, unknown>)[id])
    if (exePath) found[id] = exePath
  }
  return found
}

/**
 * Chọn giá trị registry dùng được đầu tiên. HKLM có thể còn sót đường dẫn của bản
 * đã gỡ trong khi HKCU mới đúng → phải thử hết. `browser.exe` là tên chung (Yandex
 * Browser cũng dùng) nên Cốc Cốc chỉ nhận đường dẫn có thư mục CocCoc.
 */
export function pickRegistryPath(id: BrowserId, values: unknown): string | null {
  if (!Array.isArray(values)) return null
  for (const raw of values) {
    if (typeof raw !== 'string' || raw.trim() === '') continue
    // Bỏ dấu nháy bao quanh, expand %VAR%, chỉ nhận nếu file tồn tại.
    const expanded = expandEnv(raw.trim().replace(/^"(.*)"$/, '$1'))
    if (!expanded || !existsSync(expanded)) continue
    if (id === 'coccoc' && !/[\\/]coccoc[\\/]/i.test(expanded)) continue
    return expanded
  }
  return null
}

/** So sánh phiên bản theo từng số (không so chuỗi: 9.0 < 10.0). */
function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10))
  const pb = b.split('.').map((n) => Number.parseInt(n, 10))
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

/**
 * Version từ thư mục con dạng số phiên bản cạnh exe (Application\<x.y.z.w>\).
 * KHÔNG chạy exe --version (trên Windows nó mở cửa sổ). Đang cập nhật có thể
 * có 2 thư mục → lấy bản cao nhất. Không lấy được → null.
 */
function readVersion(exePath: string): string | null {
  try {
    const versions = readdirSync(dirname(exePath), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && /^\d+(\.\d+)+$/.test(entry.name))
      .map((entry) => entry.name)
      .sort(compareVersions)
    return versions.length > 0 ? versions[versions.length - 1] : null
  } catch {
    return null
  }
}

async function detectOnce(): Promise<BrowserInfo[]> {
  const now = new Date().toISOString()

  if (process.platform !== 'win32') {
    const infos = BROWSER_IDS.map(
      (id): BrowserInfo => ({
        id,
        displayName: DISPLAY_NAMES[id],
        installed: false,
        exePath: null,
        version: null,
        lastCheckedAt: now
      })
    )
    for (const info of infos) browsersRepo.upsertDetection(info)
    return browsersRepo.list()
  }

  const exePaths = new Map<BrowserId, string | null>()
  const missing: BrowserId[] = []
  for (const id of BROWSER_IDS) {
    const found = findByPaths(id)
    exePaths.set(id, found)
    if (!found) missing.push(id)
  }
  if (missing.length > 0) {
    const fromRegistry = await findByRegistry(missing)
    for (const id of missing) {
      if (fromRegistry) {
        exePaths.set(id, fromRegistry[id] ?? null)
        continue
      }
      // Không đọc được registry (PowerShell chậm/treo): giữ kết quả lần trước nếu
      // file còn đó, tránh báo nhầm "chưa cài".
      const previous = browsersRepo.get(id)?.exePath ?? null
      if (previous && existsSync(previous)) exePaths.set(id, previous)
    }
  }

  for (const id of BROWSER_IDS) {
    const exePath = exePaths.get(id) ?? null
    browsersRepo.upsertDetection({
      id,
      displayName: DISPLAY_NAMES[id],
      installed: exePath !== null,
      exePath,
      version: exePath ? readVersion(exePath) : null,
      lastCheckedAt: now
    })
  }

  const list = browsersRepo.list()
  log.info(
    '[detector]',
    list
      .map((b) => `${b.id}=${b.installed ? `true (${b.exePath}, v${b.version ?? '?'})` : 'false'}`)
      .join(' ')
  )
  return list
}

// Gọi detect 2 lần liên tiếp nhanh: lần gọi chồng nhau dùng chung một lượt chạy.
let inFlight: Promise<BrowserInfo[]> | null = null

export function detectBrowsers(): Promise<BrowserInfo[]> {
  if (inFlight) return inFlight
  inFlight = detectOnce().finally(() => {
    inFlight = null
  })
  return inFlight
}
