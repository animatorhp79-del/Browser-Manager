// Script kiểm tra tạm S09 (không đưa vào build): prefs-manager chạy trên thư mục tạm.
// Chạy từ thư mục gốc dự án: node scripts/dev/s09-prefs.mjs
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { rolldown } from 'rolldown'

const root = mkdtempSync(join(tmpdir(), 'bm-s09-prefs-Phúc-'))
let failures = 0
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!cond) failures++
}

/** Mở file với FileShare.None trong PowerShell, trả hàm nhả khoá. */
async function lock(file) {
  const child = spawn(
    'powershell',
    ['-NoProfile', '-Command', "$h=[IO.File]::Open($env:BM_LOCK,'Open','ReadWrite','None');'ok';Start-Sleep 60"],
    { env: { ...process.env, BM_LOCK: file }, windowsHide: true }
  )
  await new Promise((resolve, reject) => {
    child.stdout.once('data', resolve)
    child.once('exit', () => reject(new Error('Không khoá được file')))
  })
  return () =>
    new Promise((resolve) => {
      child.once('exit', resolve)
      child.kill()
    })
}

try {
  // log.ts cần electron để biết thư mục log → thay bằng module giả trỏ vào thư mục tạm.
  const bundle = await rolldown({
    input: 'src/main/services/prefs-manager.ts',
    platform: 'node',
    plugins: [
      {
        name: 'stub-electron',
        resolveId: (id) => (id === 'electron' ? '\0electron' : null),
        load: (id) =>
          id === '\0electron' ? `export const app = { getPath: () => ${JSON.stringify(root)} }` : null
      }
    ]
  })
  const out = join(root, 'prefs.mjs')
  await bundle.write({ file: out, format: 'esm' })
  const prefs = await import(pathToFileURL(out).href)

  const make = (name, text) => {
    const dir = join(root, name)
    mkdirSync(join(dir, 'Default'), { recursive: true })
    if (text !== undefined) writeFileSync(join(dir, 'Default', 'Preferences'), text)
    return dir
  }
  const read = (dir) => JSON.parse(readFileSync(prefs.getPreferencesPath(dir), 'utf8'))

  check('chưa có file → {}', JSON.stringify(prefs.readPreferences(join(root, 'none'))) === '{}')

  const merge = make('merge', JSON.stringify({ a: { keep: 1, arr: [1, 2] }, other: 'x' }))
  await prefs.mergePreferences(merge, { a: { arr: [3], add: true }, other: undefined })
  check(
    'deep-merge giữ key lạ, mảng thay nguyên, undefined xoá key',
    JSON.stringify(read(merge)) === JSON.stringify({ a: { keep: 1, arr: [3], add: true } })
  )

  await prefs.setGeolocationBlocked(merge, true)
  check('chặn vị trí → geolocation = 2', read(merge).profile.default_content_setting_values.geolocation === 2)
  await prefs.setGeolocationBlocked(merge, false)
  check(
    'bỏ chặn → xoá key geolocation, giữ key khác',
    !('geolocation' in read(merge).profile.default_content_setting_values) && read(merge).a.keep === 1
  )

  const bad = make('bad', '{hỏng')
  await prefs.mergePreferences(bad, { x: 1 })
  check(
    'JSON hỏng → Preferences.bak giữ nội dung cũ, file mới sạch',
    readFileSync(`${prefs.getPreferencesPath(bad)}.bak`, 'utf8') === '{hỏng' && read(bad).x === 1
  )

  const locked = make('locked', JSON.stringify({ important: 1 }))
  const unlock = await lock(prefs.getPreferencesPath(locked))
  let code
  try {
    await prefs.mergePreferences(locked, { x: 1 })
  } catch (err) {
    code = err.code
  }
  await unlock()
  check('file đang bị khoá → ném lỗi', ['EBUSY', 'EPERM', 'EACCES'].includes(code), code)
  check(
    'file đang bị khoá → nội dung còn nguyên, không sinh .bak/.tmp',
    read(locked).important === 1 && readdirSync(join(locked, 'Default')).length === 1
  )

  const unlockSoon = await lock(prefs.getPreferencesPath(locked))
  const merging = prefs.mergePreferences(locked, { x: 1 })
  await unlockSoon()
  await merging
  check('khoá nhả trong lúc thử lại → merge đủ key cũ + mới', read(locked).important === 1 && read(locked).x === 1)
  check('không còn file .tmp', !existsSync(`${prefs.getPreferencesPath(locked)}.tmp`))
} finally {
  rmSync(root, { recursive: true, force: true })
}
console.log(failures === 0 ? 'S09-PREFS: ALL PASS' : `S09-PREFS: ${failures} FAIL`)
process.exit(failures === 0 ? 0 : 1)
