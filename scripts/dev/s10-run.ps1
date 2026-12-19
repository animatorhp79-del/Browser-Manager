# Chạy kiểm tra S10 với thư mục dữ liệu TẠM (--user-data-dir), không đụng DB thật.
# Cần `npm.cmd run build` trước. Chạy: powershell -File scripts\dev\s10-run.ps1
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$root = Resolve-Path "$PSScriptRoot\..\.."
$dir = Join-Path $env:TEMP "bm-s10-$([guid]::NewGuid())"
$shots = Join-Path $env:TEMP "bm-s10-shots"
New-Item -ItemType Directory $dir -Force | Out-Null
New-Item -ItemType Directory $shots -Force | Out-Null
$env:CDP_PORT = '9345'
$failures = 0

$p = Start-Process "$root\node_modules\electron\dist\electron.exe" `
  -ArgumentList "`"$root`"", '--remote-debugging-port=9345', "--user-data-dir=`"$dir`"" -PassThru
try {
  Push-Location $root
  node "$root\scripts\dev\s10-check.mjs" main $dir $shots
  if ($LASTEXITCODE -ne 0) { $failures++ }

  $state = Get-Content "$dir\s10-state.json" -Raw -Encoding UTF8 | ConvertFrom-Json
  $lock = $state.lockProfile
  $lockedFile = Join-Path $lock.userDataDir 'locked.txt'
  [IO.File]::WriteAllText($lockedFile, 'khoa file')
  $handle = [IO.File]::Open($lockedFile, 'Open', 'ReadWrite', 'None')
  try {
    node "$root\scripts\dev\s10-check.mjs" locked $dir $shots
    if ($LASTEXITCODE -ne 0) { $failures++ }
  } finally { $handle.Close() }

  node "$root\scripts\dev\s10-check.mjs" cleanup $dir $shots
  if ($LASTEXITCODE -ne 0) { $failures++ }
  Pop-Location
} finally {
  Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 500
  Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
  Write-Host "Ảnh kiểm tra: $shots"
}

if ($failures -eq 0) { Write-Host 'S10-RUN: ALL PASS' } else { Write-Host "S10-RUN: $failures FAIL"; exit 1 }
