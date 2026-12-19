# Chạy kiểm tra S15 với thư mục dữ liệu TẠM có dấu cách + chữ "Phúc"
# (--user-data-dir), không đụng DB/profile thật. Mở browser thật bằng profile
# test, tắt app để lại browser mồ côi, mở lại app, đóng sạch sau test.
# Cần `npm.cmd run build` trước. Chạy: powershell -File scripts\dev\s15-run.ps1
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$root = Resolve-Path "$PSScriptRoot\..\.."
$dir = Join-Path $env:TEMP ("bm s15 Ph" + [char]0xFA + "c " + [guid]::NewGuid())
New-Item -ItemType Directory $dir -Force | Out-Null
$env:CDP_PORT = '9368'
$failures = 0

function Start-App($port) {
  $env:CDP_PORT = "$port"
  Start-Process "$root\node_modules\electron\dist\electron.exe" `
    -ArgumentList "`"$root`"", "--remote-debugging-port=$port", "--user-data-dir=`"$dir`"" -PassThru
}

try {
  Push-Location $root
  $app1 = Start-App 9368
  node "$root\scripts\dev\s15-check.mjs" phase1 $dir
  if ($LASTEXITCODE -ne 0) { $failures++ }
  # Chờ app1 thoát hẳn (phase1 tự đóng cửa sổ), browser test vẫn chạy mồ côi
  $app1.WaitForExit(15000) | Out-Null
  if (-not $app1.HasExited) { Stop-Process -Id $app1.Id -Force -ErrorAction SilentlyContinue; $failures++ }
  Start-Sleep -Seconds 2

  $app2 = Start-App 9369
  node "$root\scripts\dev\s15-check.mjs" phase2 $dir
  if ($LASTEXITCODE -ne 0) { $failures++ }
  $app2.WaitForExit(15000) | Out-Null
  if (-not $app2.HasExited) { Stop-Process -Id $app2.Id -Force -ErrorAction SilentlyContinue; $failures++ }
  Pop-Location

  # Tắt app → không còn powershell quét process do app sinh ra
  Start-Sleep -Seconds 2
  $needle = 'Get-Cim' + 'Instance Win32_Process'
  $left = Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" |
    Where-Object { $_.CommandLine -like "*$needle*" -and $_.ProcessId -ne $PID }
  if ($left) { Write-Host "FAIL còn powershell quét sót: $($left.ProcessId -join ',')"; $failures++ }
  else { Write-Host 'PASS tắt app không còn powershell quét process' }

  # Thời gian quét trung bình từ log monitor (ghi khi dừng)
  $logFile = Join-Path $dir 'logs\app.log'
  if (Test-Path $logFile) {
    Get-Content $logFile -Encoding UTF8 | Select-String 'monitor|launcher' | Select-Object -Last 5 |
      ForEach-Object { Write-Host "LOG $_" }
  }
} finally {
  # Dọn browser test còn sót theo đúng thư mục tạm (không đụng Chrome cá nhân)
  $dirName = Split-Path $dir -Leaf
  Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe' OR Name='browser.exe'" |
    Where-Object { $_.CommandLine -like "*$dirName*" -and $_.CommandLine -notlike '*--type=*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 2
  Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
}

if ($failures -eq 0) { Write-Host 'S15-RUN: ALL PASS' } else { Write-Host "S15-RUN: $failures FAIL"; exit 1 }
