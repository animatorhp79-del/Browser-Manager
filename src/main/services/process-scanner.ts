import { spawn, type ChildProcess } from 'node:child_process'
import {
  parseNativeWindows,
  parseScanOutput,
  type NativeWindow,
  type ScannedBrowserProcess
} from '@shared/process-scan'
import { getNativeRootDirs, getProfilesBaseDir } from '../utils/paths'
import { ADD_WINDOW_TYPE } from './native-windows'

export type { ScannedBrowserProcess } from '@shared/process-scan'
export {
  extractUserDataDir,
  isPathInside,
  normalizePathKey,
  parseScanOutput
} from '@shared/process-scan'

// Quét process trình duyệt của hệ thống (S15, SPEC 6.5 sửa theo REVIEW D3/D9).
// Một lần PowerShell cho cả 3 browser; parse/lọc ở @shared/process-scan:
// chỉ process chính (không --type=) có --user-data-dir nằm TRONG thư mục
// profiles của app — Chrome cá nhân và browser.exe hãng khác không nhận nhầm.

const SCAN_TIMEOUT_MS = 4000
// OutputEncoding UTF8 là BẮT BUỘC (REVIEW D9): thiếu nó đường dẫn có dấu
// (C:\Users\Phúc\...) vỡ dấu, không bao giờ khớp profile trong DB.
const SCAN_SCRIPT =
  '[Console]::OutputEncoding=[Text.Encoding]::UTF8; ' +
  "$rows=@(Get-CimInstance Win32_Process -Filter \"Name='chrome.exe' OR Name='msedge.exe' OR Name='browser.exe'\" | " +
  'Select-Object ProcessId,Name,CommandLine,Windows); ' +
  // Chỉ hỏi cửa sổ với process chính (không --type=) đang có cửa sổ; không có thì khỏi nạp C#.
  "$main=@($rows | Where-Object { $_.CommandLine -and $_.CommandLine -notmatch '--type=' -and " +
  '[int64](Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue).MainWindowHandle -ne 0 }); ' +
  // Phần cửa sổ hỏng không được làm hỏng việc theo dõi profile App.
  `if($main.Count -gt 0){ try { ${ADD_WINDOW_TYPE}; ` +
  'foreach($r in $main){ $r.Windows=@([BmWin]::List($r.ProcessId)) } } catch {} }; ' +
  'if($rows.Count -gt 0){ ConvertTo-Json -InputObject $rows -Compress -Depth 3 }'

export interface ScanResult {
  /** Process của profile App. */
  profiles: ScannedBrowserProcess[]
  /** Cửa sổ đang mở của các profile gốc (S21). */
  nativeWindows: NativeWindow[]
}

let inFlight: Promise<ScanResult> | null = null
let currentChild: ChildProcess | null = null
let stopped = false

/** Dừng lượt quét đang chạy (app quit): kill PowerShell, không giữ app sống. */
export function stopCurrentScan(): void {
  stopped = true
  currentChild?.kill()
  currentChild = null
}

export function resumeScanning(): void {
  stopped = false
}

/**
 * Quét 1 lượt. Không chạy song song 2 lần: đang quét dở thì trả cùng promise
 * (lượt gọi sau dùng kết quả lượt đang chạy). Lỗi/timeout → throw để monitor
 * giữ nguyên trạng thái, không tính là "không thấy process".
 */
export function scanBrowserProcesses(): Promise<ScanResult> {
  if (inFlight) return inFlight
  if (process.platform !== 'win32') return Promise.resolve({ profiles: [], nativeWindows: [] })

  inFlight = new Promise<ScanResult>((resolvePromise, rejectPromise) => {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', SCAN_SCRIPT],
      { windowsHide: true }
    )
    currentChild = child
    const chunks: Buffer[] = []
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      child.kill()
      rejectPromise(new Error(`Quét process quá ${SCAN_TIMEOUT_MS}ms, đã kill PowerShell`))
    }, SCAN_TIMEOUT_MS)

    child.stdout?.on('data', (chunk: Buffer) => chunks.push(chunk))
    child.on('error', (err) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      rejectPromise(err)
    })
    child.on('close', (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (stopped) {
        rejectPromise(new Error('Quét process đã dừng (app đang thoát)'))
        return
      }
      if (code !== 0) {
        rejectPromise(new Error(`PowerShell quét process thoát với mã ${code}`))
        return
      }
      // Đọc stdout bằng Buffer rồi decode utf8 (REVIEW D9).
      const text = Buffer.concat(chunks).toString('utf8')
      try {
        resolvePromise({
          profiles: parseScanOutput(text, getProfilesBaseDir()),
          nativeWindows: parseNativeWindows(text, getNativeRootDirs())
        })
      } catch (err) {
        rejectPromise(err instanceof Error ? err : new Error(String(err)))
      }
    })
  }).finally(() => {
    inFlight = null
    currentChild = null
  })
  return inFlight
}
