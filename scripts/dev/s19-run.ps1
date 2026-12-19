# Cài thử bản đóng gói S19 vào thư mục TẠM, lái app đã cài qua CDP với
# --user-data-dir tạm (có dấu cách + dấu), cài đè, gỡ cài; đối chiếu dữ
# liệu thật %APPDATA%\Browser Manager không đổi. Cần npm run dist trước.
param([string]$ShotDir = '')
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$root = Resolve-Path "$PSScriptRoot\..\.."
$ver = (Get-Content (Join-Path $root 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
$setup = Join-Path $root "release\$ver\browser-profile-manager-$ver-setup.exe"
# May da cai ban that thi bo cai se go mat ban do (cung appId) -> dung.
$real = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue |
  Where-Object { $_.DisplayName -like 'Browser Manager*' }
if ($real) { Write-Host 'DUNG: may dang cai Browser Manager that, khong chay tiep.'; exit 2 }
$tmp = Join-Path $env:TEMP ("bm-s19-" + [guid]::NewGuid())
$installDir = Join-Path $tmp 'install'
$dataDir = Join-Path $tmp 'dữ liệu Phúc'
New-Item -ItemType Directory $installDir, $dataDir -Force | Out-Null
$failures = 0
function Check($name, $cond, $detail = '') {
  if ($cond) { Write-Host "PASS $name $detail" } else { Write-Host "FAIL $name $detail"; $script:failures++ }
}
$realDb = Join-Path $env:APPDATA 'Browser Manager\browser-manager.db'
$realHashBefore = if (Test-Path $realDb) { (Get-FileHash $realDb).Hash } else { '(chua co)' }
$shortcut = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Browser Manager.lnk'
$shortcutBefore = Test-Path $shortcut
Write-Host "DB that truoc: $realHashBefore; shortcut truoc: $shortcutBefore"

try {
  $p = Start-Process $setup -ArgumentList '/S', "/D=$installDir" -Wait -PassThru
  Check 'cai silent exit 0' ($p.ExitCode -eq 0) "exit=$($p.ExitCode)"
  $exe = Join-Path $installDir 'Browser Manager.exe'
  Check 'exe da cai ton tai' (Test-Path $exe)
  Check 'shortcut Desktop duoc tao' ((Test-Path $shortcut) -or $shortcutBefore)
  Check 'uninstaller ton tai' (Test-Path (Join-Path $installDir 'Uninstall Browser Manager.exe'))

  Push-Location $root
  if ($ShotDir) { node "$root\scripts\dev\s19-check.mjs" $exe $dataDir (Join-Path $ShotDir 's19-packaged.png') }
  else { node "$root\scripts\dev\s19-check.mjs" $exe $dataDir }
  if ($LASTEXITCODE -ne 0) { $failures++ }
  Pop-Location
  Start-Sleep -Seconds 2
  $dbTemp = Join-Path $dataDir 'browser-manager.db'
  Check 'DB tam con sau khi dong app' (Test-Path $dbTemp)
  $hashTemp = (Get-FileHash $dbTemp).Hash

  $p = Start-Process $setup -ArgumentList '/S', "/D=$installDir" -Wait -PassThru
  Check 'cai de silent exit 0' ($p.ExitCode -eq 0)
  Check 'du lieu con nguyen sau cai de' ((Get-FileHash $dbTemp).Hash -eq $hashTemp)

  $un = Join-Path $installDir 'Uninstall Browser Manager.exe'
  $p = Start-Process $un -ArgumentList '/S' -Wait -PassThru
  Start-Sleep -Seconds 3
  Check 'go cai exit 0' ($p.ExitCode -eq 0) "exit=$($p.ExitCode)"
  Check 'exe da bi go' (-not (Test-Path $exe))
  Check 'du lieu van con sau go cai (deleteAppDataOnUninstall=false)' (Test-Path $dbTemp)
  $realHashAfter = if (Test-Path $realDb) { (Get-FileHash $realDb).Hash } else { '(chua co)' }
  Check 'DB that khong doi' ($realHashAfter -eq $realHashBefore)
  if (-not $shortcutBefore) {
    Check 'shortcut da bi go theo app' (-not (Test-Path $shortcut))
    if (Test-Path $shortcut) { Remove-Item $shortcut -Force }
  }
} finally {
  Start-Sleep -Seconds 2
  node -e "require('node:fs').rmSync(process.argv[1],{recursive:true,force:true})" $tmp
  if (Test-Path $tmp) { Write-Host "FAIL con sot thu muc tam $tmp"; $failures++ }
  else { Write-Host 'PASS da don sach thu muc tam' }
}
if ($failures -eq 0) { Write-Host 'S19-RUN: ALL PASS' } else { Write-Host "S19-RUN: $failures FAIL"; exit 1 }
