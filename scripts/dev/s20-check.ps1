# S20 acceptance self-checks: grep AGENTS 4b + restart 5x (temp data dir).
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$root = 'E:\Tool\2026\Browser-Manager'
Set-Location $root
$fail = 0
function Report($name, $ok, $extra) {
  if ($ok) { Write-Host "PASS $name $extra" } else { Write-Host "FAIL $name $extra"; $script:fail++ }
}

# --- Grep checks in src ---
$src = Get-ChildItem src -Recurse -Include *.ts, *.tsx | Where-Object { $_.FullName -notmatch 'node_modules' }
function GrepCount($pattern, $files) {
  $m = $files | Select-String -Pattern $pattern
  if ($null -eq $m) { return 0 }
  return @($m).Count
}
Report 'grep datetime(now)' ((GrepCount "datetime\('now'\)" $src) -eq 0) ''
# LIKE chi trong comment giai thich khong dung LIKE
$likeCode = $src | Select-String -Pattern '\bLIKE\b' | Where-Object { $_.Line.Trim() -notmatch '^//|^\*' }
Report 'grep SQL LIKE (code)' (@($likeCode).Count -eq 0) ''
Report 'grep localStorage' ((GrepCount 'localStorage' $src) -eq 0) ''
Report 'grep reg query/reg.exe' ((GrepCount 'reg(\.exe)? (query|add)' $src) -eq 0) ''
$cl = $src | Select-String -Pattern 'console\.log' | Where-Object { $_.Path -notmatch 'utils\\log\.ts' }
Report 'grep console.log (ngoai log.ts)' (@($cl).Count -eq 0) ''
Report 'grep TODO' ((GrepCount 'TODO' $src) -eq 0) ''
Report 'grep proxy-extension' ((GrepCount 'proxy-extension' $src) -eq 0) ''
$renderer = $src | Where-Object { $_.FullName -match 'renderer' -and $_.Name -notin @('BrowserIcon.tsx', 'tokens.css') }
Report 'grep hex renderer (tru BrowserIcon/tokens)' ((GrepCount '#[0-9a-fA-F]{6}\b' $renderer) -eq 0) ''
# webContents.send must be guarded: list send sites
$sends = $src | Select-String -Pattern 'webContents\.send'
Write-Host "INFO webContents.send sites: $(@($sends).Count)"
$sends | ForEach-Object { Write-Host "  $($_.Path.Replace($root,'')):$($_.LineNumber) $($_.Line.Trim())" }
# PowerShell scripts in src must set OutputEncoding
$ps = $src | Select-String -Pattern 'powershell'
Write-Host "INFO powershell refs: $(@($ps).Count)"
$ps | ForEach-Object { Write-Host "  $($_.Path.Replace($root,'')):$($_.LineNumber) $($_.Line.Trim())" }
Report 'OutputEncoding present' ((GrepCount 'OutputEncoding' $src) -ge 1) ''
# startsWith on paths (manual review list)
$sw = $src | Select-String -Pattern '\.startsWith\('
Write-Host "INFO startsWith sites: $(@($sw).Count)"
$sw | ForEach-Object { Write-Host "  $($_.Path.Replace($root,'')):$($_.LineNumber) $($_.Line.Trim())" }
# Time display
$dt = $src | Select-String -Pattern 'DateTimeFormat|toLocaleString|toLocaleDateString|toLocaleTimeString'
Write-Host "INFO time-format sites: $(@($dt).Count)"
$dt | ForEach-Object { Write-Host "  $($_.Path.Replace($root,'')):$($_.LineNumber) $($_.Line.Trim())" }
# Password never to renderer: grep password in ipc/preload
$ipcFiles = $src | Where-Object { $_.FullName -match 'main\\ipc|preload' }
$pw = $ipcFiles | Select-String -Pattern 'password'
Write-Host "INFO password refs in ipc/preload: $(@($pw).Count)"
$pw | ForEach-Object { Write-Host "  $($_.Path.Replace($root,'')):$($_.LineNumber) $($_.Line.Trim())" }

# --- Restart app 5 times with temp user-data-dir ---
$electron = Join-Path $root 'node_modules\electron\dist\electron.exe'
$dir = Join-Path $env:TEMP ("bm s20 " + [guid]::NewGuid())
New-Item -ItemType Directory $dir -Force | Out-Null
try {
  for ($i = 1; $i -le 5; $i++) {
    $logFile = Join-Path $dir 'logs\app.log'
    $before = 0
    if (Test-Path $logFile) { $before = @(Select-String -Path $logFile -Pattern 'DB ready').Count }
    $p = Start-Process $electron -ArgumentList @($root, "`"--user-data-dir=$dir`"") -WorkingDirectory $root -PassThru
    $ready = $false
    for ($w = 0; $w -lt 40; $w++) {
      Start-Sleep -Milliseconds 500
      if ((Test-Path $logFile) -and (@(Select-String -Path $logFile -Pattern 'DB ready').Count -gt $before)) { $ready = $true; break }
      if ($p.HasExited) { break }
    }
    Report "restart $i DB ready" $ready "exited=$($p.HasExited)"
    if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 1
    # kill any leftover electron of this temp dir
    Get-CimInstance Win32_Process -Filter "Name='electron.exe'" |
      Where-Object { $_.CommandLine -and $_.CommandLine.Contains($dir) } |
      ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Milliseconds 500
  }
  $log = Get-Content (Join-Path $dir 'logs\app.log') -Encoding UTF8 -ErrorAction SilentlyContinue
  $dbReady = @($log | Select-String 'DB ready').Count
  Report 'DB ready lines = 5' ($dbReady -eq 5) "count=$dbReady"
  $errs = @($log | Select-String '\[ERROR\]|Uncaught|Unhandled').Count
  Report 'no ERROR in log' ($errs -eq 0) "count=$errs"
} finally {
  Start-Sleep -Seconds 1
  node -e "require('node:fs').rmSync(process.argv[1],{recursive:true,force:true})" $dir
  Report 'temp cleaned' (-not (Test-Path $dir)) ''
}
if ($fail -eq 0) { Write-Host 'S20-CHECK: ALL PASS' } else { Write-Host "S20-CHECK: $fail FAIL"; exit 1 }
