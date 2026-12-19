# Chạy kiểm tra S13 với thư mục dữ liệu TẠM (--user-data-dir), không đụng DB thật.
# Cần `npm.cmd run build` trước. Chạy: powershell -File scripts\dev\s13-run.ps1
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$root = Resolve-Path "$PSScriptRoot\..\.."
$dir = Join-Path $env:TEMP "bm-s13-$([guid]::NewGuid())"
$shots = Join-Path $env:TEMP "bm-s13-shots"
New-Item -ItemType Directory $dir -Force | Out-Null
New-Item -ItemType Directory $shots -Force | Out-Null
$env:CDP_PORT = '9348'
$failures = 0

$p = Start-Process "$root\node_modules\electron\dist\electron.exe" `
  -ArgumentList "`"$root`"", '--remote-debugging-port=9348', "--user-data-dir=`"$dir`"" -PassThru
try {
  Push-Location $root
  node "$root\scripts\dev\s13-check.mjs" $dir $shots
  if ($LASTEXITCODE -ne 0) { $failures++ }
  Pop-Location
} finally {
  Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 500
  Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
  Write-Host "Ảnh kiểm tra: $shots"
}

if ($failures -eq 0) { Write-Host 'S13-RUN: ALL PASS' } else { Write-Host "S13-RUN: $failures FAIL"; exit 1 }
