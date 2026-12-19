# Chạy kiểm tra S17 với thư mục dữ liệu TẠM (--user-data-dir), không đụng
# DB/profile thật. Cần `npm.cmd run build` trước.
# Chạy: powershell -File scripts\dev\s17-run.ps1
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$root = Resolve-Path "$PSScriptRoot\..\.."
$dir = Join-Path $env:TEMP ("bm s17 " + [guid]::NewGuid())
New-Item -ItemType Directory $dir -Force | Out-Null
$failures = 0

try {
  Push-Location $root
  node "$root\scripts\dev\s17-check.mjs" $dir
  if ($LASTEXITCODE -ne 0) { $failures++ }
  Pop-Location
} finally {
  Start-Sleep -Seconds 2
  # Remove-Item hay sót đường dẫn dài (ghi chú S15) → dùng fs.rmSync của Node.
  # Junction trong profile test trỏ vào thư mục con của $dir: xoá junction trước
  # để rmSync không đi theo vào dữ liệu ngoài profiles (vẫn trong $dir nên an toàn).
  node -e "require('node:fs').rmSync(process.argv[1],{recursive:true,force:true})" $dir
  if (Test-Path $dir) {
    Write-Host "FAIL còn sót thư mục tạm $dir"
    $failures++
  } else {
    Write-Host 'PASS đã dọn sạch thư mục tạm'
  }
}

if ($failures -eq 0) { Write-Host 'S17-RUN: ALL PASS' } else { Write-Host "S17-RUN: $failures FAIL"; exit 1 }
