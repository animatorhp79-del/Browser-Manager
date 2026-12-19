# Thử DB hỏng bằng thư mục dữ liệu TẠM, không đụng DB thật và không tắt app Electron khác.
# Cần `npm run build` trước. Chạy: powershell -File scripts/dev/s08-db-corrupt.ps1
$ErrorActionPreference = 'Stop'
$root = Resolve-Path "$PSScriptRoot\..\.."
$dir = Join-Path $env:TEMP "bm-s08-$([guid]::NewGuid())"
New-Item -ItemType Directory $dir | Out-Null
[IO.File]::WriteAllText("$dir\browser-manager.db", 'day khong phai sqlite')
$p = Start-Process "$root\node_modules\electron\dist\electron.exe" -ArgumentList "`"$root`"", '--remote-debugging-port=9343', "--user-data-dir=`"$dir`"" -PassThru
try {
  $env:CDP_PORT = '9343'
  node "$root\scripts\dev\s08-check.mjs" corrupted $env:TEMP
  Get-ChildItem $dir -Filter '*.db*' | ForEach-Object Name
} finally { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
