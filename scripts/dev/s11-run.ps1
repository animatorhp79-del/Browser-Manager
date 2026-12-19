# Chạy kiểm tra S11 với thư mục dữ liệu TẠM (--user-data-dir), không đụng DB thật.
# Cần `npm.cmd run build` trước. Chạy: powershell -File scripts\dev\s11-run.ps1
# Ca getProxyWithSecret cần hook tạm globalThis.__bmGetProxyWithSecret trong main
# (gắn tạm khi kiểm tra S11, đã gỡ trước khi commit — xem PROGRESS.md).
# Không có hook thì chạy chế độ smoke: powershell -File scripts\dev\s11-run.ps1 -Smoke
param([switch]$Smoke)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$root = Resolve-Path "$PSScriptRoot\..\.."
$dir = Join-Path $env:TEMP "bm-s11-$([guid]::NewGuid())"
New-Item -ItemType Directory $dir -Force | Out-Null
$env:CDP_PORT = '9346'
$env:INSPECT_PORT = '9231'
$failures = 0

$p = Start-Process "$root\node_modules\electron\dist\electron.exe" `
  -ArgumentList "`"$root`"", '--remote-debugging-port=9346', '--inspect=9231', "--user-data-dir=`"$dir`"" -PassThru
try {
  Push-Location $root
  if ($Smoke) {
    node "$root\scripts\dev\s11-check.mjs" smoke $dir
  } else {
    node "$root\scripts\dev\s11-check.mjs" main $dir
  }
  if ($LASTEXITCODE -ne 0) { $failures++ }
  Pop-Location
} finally {
  Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 500
  Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
}

if ($failures -eq 0) { Write-Host 'S11-RUN: ALL PASS' } else { Write-Host "S11-RUN: $failures FAIL"; exit 1 }
