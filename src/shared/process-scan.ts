import { isAbsolute, relative, resolve, sep } from 'node:path'

// Hàm thuần parse output quét process (S15, REVIEW D3): đặt ở shared như
// proxy-string.ts để script dev gọi trực tiếp với dữ liệu giả. Chỉ main
// process import file này (renderer không dùng).

export interface ScannedBrowserProcess {
  pid: number
  name: string
  userDataDir: string
  /** Browser được mở qua local forwarder của app (proxy có xác thực). */
  viaForwarder: boolean
}

/**
 * Cờ đánh dấu launcher thêm vào khi mở qua forwarder; Chromium bỏ qua switch lạ. Không suy từ
 * --proxy-server=http://127.0.0.1:… được vì người dùng có thể tự chạy proxy trên máy.
 */
export const FORWARDER_SWITCH = '--bm-proxy-forwarder'

/** Chuẩn hoá đường dẫn để so sánh: resolve + bỏ dấu \ cuối + lowercase (AGENTS 4b.5). */
export function normalizePathKey(dir: string): string {
  const resolved = resolve(dir)
  const trimmed = resolved.length > 3 ? resolved.replace(/[\\/]+$/, '') : resolved
  return trimmed.toLowerCase()
}

/** dir có nằm strictly bên trong base không (path.relative, không startsWith). */
export function isPathInside(dir: string, base: string): boolean {
  const rel = relative(resolve(base), resolve(dir))
  return rel !== '' && !rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel)
}

/**
 * Lấy --user-data-dir từ CommandLine (REVIEW D3, mở rộng sau đo thật S15):
 * đường dẫn có dấu cách xuất hiện ở 2 dạng tuỳ cách spawn —
 * --user-data-dir="C:\\...\\Browser Manager\\..." (nháy quanh giá trị) hoặc
 * "--user-data-dir=C:\\...\\Browser Manager\\..." (Node bọc nháy quanh cả
 * switch khi spawn bằng mảng args). Không dấu cách thì không nháy.
 */
export function extractUserDataDir(commandLine: string): string | null {
  const quotedValue = /--user-data-dir="([^"]+)"/.exec(commandLine)
  if (quotedValue) return quotedValue[1]
  const quotedSwitch = /"--user-data-dir=([^"]+)"/.exec(commandLine)
  if (quotedSwitch) return quotedSwitch[1]
  const plain = /--user-data-dir=(\S+)/.exec(commandLine)
  return plain ? plain[1] : null
}

interface RawProcess {
  ProcessId?: unknown
  Name?: unknown
  CommandLine?: unknown
}

/**
 * Parse output ConvertTo-Json của PowerShell thành danh sách process chính
 * thuộc profile của app. Hàm thuần (trừ base dir truyền vào) để script dev
 * kiểm tra bằng dữ liệu giả: object đơn, mảng, rỗng, CommandLine null,
 * đường dẫn có dấu cách + chữ "Phúc".
 */
export function parseScanOutput(text: string, profilesBaseDir: string): ScannedBrowserProcess[] {
  const trimmed = text.replace(/^\uFEFF/, '').trim()
  if (trimmed === '') return []
  // JSON hỏng → ném lỗi (lượt quét hỏng), không trả [] vì [] nghĩa là "không browser nào chạy".
  const parsed: unknown = JSON.parse(trimmed)
  // ConvertTo-Json trả object đơn (không phải mảng) khi chỉ có 1 process.
  const rows: RawProcess[] = Array.isArray(parsed)
    ? (parsed as RawProcess[])
    : parsed !== null && typeof parsed === 'object'
      ? [parsed as RawProcess]
      : []

  const result: ScannedBrowserProcess[] = []
  const seenPids = new Set<number>()
  for (const row of rows) {
    const pid = typeof row.ProcessId === 'number' ? row.ProcessId : Number(row.ProcessId)
    const name = typeof row.Name === 'string' ? row.Name : ''
    // CommandLine null: process của user khác / quyền cao hơn — bỏ qua.
    const commandLine = typeof row.CommandLine === 'string' ? row.CommandLine : null
    if (!Number.isInteger(pid) || pid <= 0 || commandLine === null) continue
    // Chỉ process chính: process con (renderer, gpu…) đều mang --type=.
    if (commandLine.includes('--type=')) continue
    const userDataDir = extractUserDataDir(commandLine)
    if (userDataDir === null) continue
    // Chỉ khớp theo user-data-dir trong thư mục profiles của app, không theo tên exe.
    if (!isPathInside(userDataDir, profilesBaseDir)) continue
    if (seenPids.has(pid)) continue
    seenPids.add(pid)
    result.push({
      pid,
      name,
      userDataDir,
      viaForwarder: commandLine.split(/[\s"]+/).includes(FORWARDER_SWITCH)
    })
  }
  return result
}
