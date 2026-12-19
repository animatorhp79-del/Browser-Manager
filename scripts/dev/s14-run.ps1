# Chạy kiểm tra S14 với thư mục dữ liệu TẠM có dấu cách (--user-data-dir),
# không đụng DB/profile thật. Mở browser thật bằng profile test, đóng sạch sau test.
# Cần `npm.cmd run build` trước. Chạy: powershell -File scripts\dev\s14-run.ps1
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$root = Resolve-Path "$PSScriptRoot\..\.."
$dir = Join-Path $env:TEMP "bm s14 $([guid]::NewGuid())"
$shots = Join-Path $env:TEMP "bm-s14-shots"
New-Item -ItemType Directory $dir -Force | Out-Null
New-Item -ItemType Directory $shots -Force | Out-Null
$env:CDP_PORT = '9358'
$failures = 0

$p = Start-Process "$root\node_modules\electron\dist\electron.exe" `
  -ArgumentList "`"$root`"", '--remote-debugging-port=9358', "--user-data-dir=`"$dir`"" -PassThru
try {
  Push-Location $root
  node "$root\scripts\dev\s14-check.mjs" $dir $shots
  if ($LASTEXITCODE -ne 0) { $failures++ }
  Pop-Location
} finally {
  Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 2
  Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
  Write-Host "Ảnh kiểm tra: $shots"
}

if ($failures -eq 0) { Write-Host 'S14-RUN: ALL PASS' } else { Write-Host "S14-RUN: $failures FAIL"; exit 1 }
