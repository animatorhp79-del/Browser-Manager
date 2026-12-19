# Chạy kiểm tra S12 với thư mục dữ liệu TẠM (--user-data-dir), không đụng DB thật.
# Cần `npm.cmd run build` trước. Chạy: powershell -File scripts\dev\s12-run.ps1
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$root = Resolve-Path "$PSScriptRoot\..\.."
$dir = Join-Path $env:TEMP "bm-s12-$([guid]::NewGuid())"
New-Item -ItemType Directory $dir -Force | Out-Null
$env:CDP_PORT = '9347'
$failures = 0

$p = Start-Process "$root\node_modules\electron\dist\electron.exe" `
  -ArgumentList "`"$root`"", '--remote-debugging-port=9347', "--user-data-dir=`"$dir`"" -PassThru
try {
  Push-Location $root
  node "$root\scripts\dev\s12-check.mjs" $dir
  if ($LASTEXITCODE -ne 0) { $failures++ }
  Pop-Location
} finally {
  Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 500
  Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
}

if ($failures -eq 0) { Write-Host 'S12-RUN: ALL PASS' } else { Write-Host "S12-RUN: $failures FAIL"; exit 1 }
