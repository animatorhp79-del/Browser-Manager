# Kiểm tra tạm S08: DB rác -> toast DB_CORRUPTED, xong trả DB thật nguyên trạng.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$db = 'C:\Users\Admin\AppData\Roaming\Browser Manager\browser-manager.db'
$bak = "$db.s08-backup"
if (Test-Path $bak) { throw "Backup da ton tai: $bak" }
$hashBefore = (Get-FileHash $db -Algorithm SHA256).Hash
$sizeBefore = (Get-Item $db).Length
$corruptBefore = @(Get-ChildItem "$db.corrupt-*" -ErrorAction SilentlyContinue | ForEach-Object Name)
Write-Output "DB truoc: size=$sizeBefore sha256=$hashBefore corruptCu=$($corruptBefore -join ',')"

try {
  Rename-Item $db $bak
  foreach ($suffix in @('-wal', '-shm')) {
    if (Test-Path "$db$suffix") { Rename-Item "$db$suffix" "$bak$suffix" }
  }
  [IO.File]::WriteAllBytes($db, [Text.Encoding]::ASCII.GetBytes('day khong phai sqlite db rac s08'))
  Set-Location 'E:\Tool\2026\Browser-Manager'
  $p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'npx electron-vite dev -- --remote-debugging-port=9223' -WorkingDirectory (Get-Location).Path -PassThru -RedirectStandardOutput "$env:TEMP\s08-corrupt-out.log" -RedirectStandardError "$env:TEMP\s08-corrupt-err.log"
  Start-Sleep 10
  node scripts\dev\s08-check.mjs corrupted $env:TEMP
} finally {
  Get-Process electron -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep 2
  foreach ($suffix in @('', '-wal', '-shm')) {
    if (Test-Path "$db$suffix") { Remove-Item "$db$suffix" -Force }
  }
  Get-ChildItem "$db.corrupt-*" -ErrorAction SilentlyContinue |
    Where-Object { $corruptBefore -notcontains $_.Name } |
    ForEach-Object { Write-Output "Xoa file corrupt vua tao: $($_.Name)"; Remove-Item $_.FullName -Force }
  if (Test-Path $bak) { Rename-Item $bak $db }
  foreach ($suffix in @('-wal', '-shm')) {
    if (Test-Path "$bak$suffix") { Rename-Item "$bak$suffix" "$db$suffix" }
  }
}
$hashAfter = (Get-FileHash $db -Algorithm SHA256).Hash
$sizeAfter = (Get-Item $db).Length
Write-Output "DB sau: size=$sizeAfter sha256=$hashAfter"
Write-Output "DB nguyen trang: $($hashBefore -eq $hashAfter -and $sizeBefore -eq $sizeAfter)"
