# Chạy kiểm tra S18 với thư mục dữ liệu TẠM (--user-data-dir), không đụng
# DB/profile thật. Cần `npm.cmd run build` trước.
# Chạy: powershell -File scripts\dev\s18-run.ps1 [-Mode boundary] [-ShotDir <thư mục ảnh>]
param(
  [string]$Mode = 'full',
  [string]$ShotDir = ''
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$root = Resolve-Path "$PSScriptRoot\..\.."
$dir = Join-Path $env:TEMP ("bm s18 " + [guid]::NewGuid())
New-Item -ItemType Directory $dir -Force | Out-Null
$failures = 0

try {
  Push-Location $root
  if ($ShotDir) {
    node "$root\scripts\dev\s18-check.mjs" $dir $Mode $ShotDir
  } else {
    node "$root\scripts\dev\s18-check.mjs" $dir $Mode
  }
  if ($LASTEXITCODE -ne 0) { $failures++ }
  Pop-Location
} finally {
  Start-Sleep -Seconds 2
  # Remove-Item hay sót đường dẫn dài (ghi chú S15) → dùng fs.rmSync của Node.
  node -e "require('node:fs').rmSync(process.argv[1],{recursive:true,force:true})" $dir
  if (Test-Path $dir) {
    Write-Host "FAIL còn sót thư mục tạm $dir"
    $failures++
  } else {
    Write-Host 'PASS đã dọn sạch thư mục tạm'
  }
}

if ($failures -eq 0) { Write-Host "S18-RUN $Mode`: ALL PASS" } else { Write-Host "S18-RUN $Mode`: $failures FAIL"; exit 1 }
