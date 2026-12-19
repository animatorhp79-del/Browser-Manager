# Chạy kiểm tra S16 với thư mục dữ liệu TẠM (--user-data-dir), không đụng
# DB/profile thật. Upstream proxy auth dựng local trong s16-check.mjs.
# Cần `npm.cmd run build` trước. Chạy: powershell -File scripts\dev\s16-run.ps1
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$root = Resolve-Path "$PSScriptRoot\..\.."
$dir = Join-Path $env:TEMP ("bm s16 " + [guid]::NewGuid())
New-Item -ItemType Directory $dir -Force | Out-Null
$failures = 0

function Start-App($port) {
  $env:CDP_PORT = "$port"
  $inspectPort = $port + 52
  $env:INSPECT_PORT = "$inspectPort"
  $proc = Start-Process "$root\node_modules\electron\dist\electron.exe" `
    -ArgumentList "`"$root`"", "--inspect=$inspectPort", "--remote-debugging-port=$port", "--user-data-dir=`"$dir`"" -PassThru
  $env:APP_PID = "$($proc.Id)"
  return $proc
}

try {
  Push-Location $root
  $app1 = Start-App 9378
  node "$root\scripts\dev\s16-check.mjs" phase1 $dir
  if ($LASTEXITCODE -ne 0) { $failures++ }
  # Phase1 tự thoát app bằng dialog Vẫn thoát; browser test chạy mồ côi
  $app1.WaitForExit(20000) | Out-Null
  if (-not $app1.HasExited) {
    Write-Host 'FAIL app1 không thoát sau Vẫn thoát'
    Stop-Process -Id $app1.Id -Force -ErrorAction SilentlyContinue
    $failures++
  } else {
    Write-Host 'PASS app1 đã thoát hẳn sau Vẫn thoát'
  }
  Start-Sleep -Seconds 2

  $app2 = Start-App 9379
  node "$root\scripts\dev\s16-check.mjs" phase2 $dir
  if ($LASTEXITCODE -ne 0) { $failures++ }
  $app2.WaitForExit(20000) | Out-Null
  if (-not $app2.HasExited) {
    Write-Host 'FAIL app2 không thoát (còn forwarder/dialog?)'
    Stop-Process -Id $app2.Id -Force -ErrorAction SilentlyContinue
    $failures++
  } else {
    Write-Host 'PASS app2 thoát bình thường không dialog'
  }
  Pop-Location

  $logFile = Join-Path $dir 'logs\app.log'
  if (Test-Path $logFile) {
    Get-Content $logFile -Encoding UTF8 | Select-String 'forwarder|monitor' | Select-Object -Last 8 |
      ForEach-Object { Write-Host "LOG $_" }
  }
} finally {
  # Dọn browser test còn sót theo đúng thư mục tạm (không đụng Chrome cá nhân)
  $dirName = Split-Path $dir -Leaf
  Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe' OR Name='browser.exe'" |
    Where-Object { $_.CommandLine -like "*$dirName*" -and $_.CommandLine -notlike '*--type=*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 2
  # Remove-Item hay sót đường dẫn dài (ghi chú S15) → dùng fs.rmSync của Node
  node -e "require('node:fs').rmSync(process.argv[1],{recursive:true,force:true})" $dir
}

if ($failures -eq 0) { Write-Host 'S16-RUN: ALL PASS' } else { Write-Host "S16-RUN: $failures FAIL"; exit 1 }
