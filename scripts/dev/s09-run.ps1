# Chạy toàn bộ ca kiểm tra S09 với thư mục dữ liệu TẠM (--user-data-dir),
# không đụng DB thật và không tắt app Electron khác (bàn giao S08).
# Cần `npm run build` trước. Chạy: powershell -File scripts\dev\s09-run.ps1
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$root = Resolve-Path "$PSScriptRoot\..\.."
$dir = Join-Path $env:TEMP "bm-s09-$([guid]::NewGuid())"
$outside = "C:\Temp\bm-s09-outside-$([guid]::NewGuid())"
New-Item -ItemType Directory $dir | Out-Null
$env:CDP_PORT = '9344'
$failures = 0

function Check($name, $cond, $detail = '') {
  if ($cond) { Write-Host "PASS $name $detail" }
  else { Write-Host "FAIL $name $detail"; $script:failures++ }
}

$p = Start-Process "$root\node_modules\electron\dist\electron.exe" `
  -ArgumentList "`"$root`"", '--remote-debugging-port=9344', "--user-data-dir=`"$dir`"" -PassThru
try {
  Push-Location $root
  node "$root\scripts\dev\s09-check.mjs" main $dir
  if ($LASTEXITCODE -ne 0) { $failures++ }

  $state = Get-Content "$dir\s09-state.json" -Raw -Encoding UTF8 | ConvertFrom-Json
  $lock = $state.lockProfile
  $outProfile = $state.outsideProfile

  # --- Biên: khoá 1 file trong thư mục profile (FileShare.None) rồi delete ---
  $lockedFile = Join-Path $lock.userDataDir 'locked.txt'
  [IO.File]::WriteAllText($lockedFile, 'khoa file')
  # File đứng trước file bị khoá: không được mất khi xoá thất bại.
  $cookies = Join-Path $lock.userDataDir 'Default\Cookies'
  New-Item -ItemType Directory (Split-Path $cookies) -Force | Out-Null
  [IO.File]::WriteAllText($cookies, 'cookie')
  $handle = [IO.File]::Open($lockedFile, 'Open', 'ReadWrite', 'None')
  try {
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $res = node "$root\scripts\dev\s09-check.mjs" call-delete $lock.id | ConvertFrom-Json
    $sw.Stop()
  } finally { $handle.Close() }
  Check 'delete khi file bị khoá → DIR_PERMISSION_DENIED' `
    (-not $res.ok -and $res.code -eq 'DIR_PERMISSION_DENIED') "($($res.code), $($sw.ElapsedMilliseconds)ms)"
  Check 'xoá thất bại → dữ liệu profile KHÔNG mất file nào' ((Test-Path $cookies) -and (Test-Path $lockedFile))
  Check 'có thử lại trước khi báo lỗi (>= 1.4s cho 3 lần cách 500ms)' ($sw.ElapsedMilliseconds -ge 1400)
  $list = node "$root\scripts\dev\s09-check.mjs" list | ConvertFrom-Json
  Check 'record DB còn nguyên sau delete thất bại' (@($list | Where-Object id -eq $lock.id).Count -eq 1)
  $res = node "$root\scripts\dev\s09-check.mjs" call-delete $lock.id | ConvertFrom-Json
  Check 'mở khoá xong delete thành công' ($res.ok -eq $true)
  Check 'thư mục lock profile đã biến mất' (-not (Test-Path $lock.userDataDir))

  # --- Biên: user_data_dir sửa tay ra ngoài profiles (C:\Temp\...) ---
  New-Item -ItemType Directory $outside -Force | Out-Null
  $marker = Join-Path $outside 'marker.txt'
  [IO.File]::WriteAllText($marker, 'khong duoc xoa')
  $dbPath = Join-Path $dir 'browser-manager.db'
  node "$root\scripts\dev\s09-db.mjs" $dbPath $outProfile.id $outside | Out-Null
  Check 'sửa tay user_data_dir ra ngoài profiles' ($LASTEXITCODE -eq 0)
  $res = node "$root\scripts\dev\s09-check.mjs" call-delete $outProfile.id | ConvertFrom-Json
  Check 'delete profile ngoài profiles → báo lỗi' (-not $res.ok) "($($res.code))"
  Check 'thư mục ngoài profiles KHÔNG bị xoá, file đánh dấu còn nguyên' (Test-Path $marker)
  $list = node "$root\scripts\dev\s09-check.mjs" list | ConvertFrom-Json
  Check 'record DB còn nguyên sau delete bị từ chối' (@($list | Where-Object id -eq $outProfile.id).Count -eq 1)

  # --- Biên: user_data_dir = profiles\chrome (nằm trong profiles nhưng chứa mọi profile Chrome) ---
  $chromeDir = Split-Path $outProfile.userDataDir
  node "$root\scripts\dev\s09-db.mjs" $dbPath $outProfile.id $chromeDir | Out-Null
  $res = node "$root\scripts\dev\s09-check.mjs" call-delete $outProfile.id | ConvertFrom-Json
  Check 'delete profile trỏ vào profiles\chrome → báo lỗi' (-not $res.ok) "($($res.code))"
  Check 'thư mục profiles\chrome còn nguyên' (Test-Path $outProfile.userDataDir)

  # Khôi phục DB rồi xoá dọn: profile test biến mất, thư mục ngoài vẫn còn.
  node "$root\scripts\dev\s09-db.mjs" $dbPath $outProfile.id $outProfile.userDataDir | Out-Null
  $res = node "$root\scripts\dev\s09-check.mjs" call-delete $outProfile.id | ConvertFrom-Json
  Check 'khôi phục DB xong delete thành công' ($res.ok -eq $true)
  Check 'thư mục ngoài profiles vẫn còn sau delete hợp lệ' (Test-Path $marker)

  $list = node "$root\scripts\dev\s09-check.mjs" list | ConvertFrom-Json
  Check 'DB sạch: không còn profile test nào' (@($list).Count -eq 0) "(con $(@($list).Count))"
  Pop-Location
} finally {
  Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 500
  Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item $outside -Recurse -Force -ErrorAction SilentlyContinue
}

if ($failures -eq 0) { Write-Host 'S09-RUN: ALL PASS' } else { Write-Host "S09-RUN: $failures FAIL"; exit 1 }
