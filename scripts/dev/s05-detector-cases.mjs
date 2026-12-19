// Script kiểm tra tạm S05: ca lỗi của browser-detector, repo giả trong bộ nhớ, không đụng DB thật.
// Chạy: node scripts/dev/s05-detector-cases.mjs
import { build } from 'vite'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'bm-s05-'))
let failed = 0
const check = (name, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failed++
  console.log(`${ok ? 'OK  ' : 'SAI '} ${name}: ${JSON.stringify(actual)}`)
}

try {
  const stubs = {
    name: 'stubs',
    enforce: 'pre',
    resolveId: (id) =>
      id.endsWith('browsers.repo') ? '\0repo' : id.endsWith('utils/log') ? '\0log' : null,
    load: (id) =>
      id === '\0repo'
        ? `const db = globalThis.__db; export const get = (id) => db.get(id) ?? null;
           export const list = () => [...db.values()]; export const upsertDetection = (i) => db.set(i.id, i)`
        : id === '\0log'
          ? 'export const info = () => {}, warn = () => {}, error = () => {}'
          : null
  }
  await build({
    configFile: false,
    logLevel: 'error',
    plugins: [stubs],
    resolve: { alias: { '@shared': resolve('src/shared') } },
    build: {
      ssr: resolve('src/main/services/browser-detector.ts'),
      outDir: dir,
      rollupOptions: { output: { entryFileNames: 'detector.mjs' } }
    }
  })
  globalThis.__db = new Map()
  const { detectBrowsers, pickRegistryPath, BROWSER_PATHS } = await import(
    pathToFileURL(join(dir, 'detector.mjs')).href
  )

  const make = (...parts) => {
    const file = join(dir, ...parts)
    mkdirSync(join(file, '..'), { recursive: true })
    writeFileSync(file, '')
    return file
  }
  const chrome = make('Phúc', 'chrome.exe')
  const coccoc = make('CocCoc', 'Browser', 'browser.exe')
  const yandex = make('Yandex', 'browser.exe')
  check('HKLM cũ, HKCU đúng', pickRegistryPath('chrome', ['C:\\khong\\co.exe', chrome]), chrome)
  check('Bỏ dấu nháy', pickRegistryPath('chrome', [`"${chrome}"`]), chrome)
  check('Yandex không bị nhận là Cốc Cốc', pickRegistryPath('coccoc', [yandex]), null)
  check('Cốc Cốc đúng thư mục', pickRegistryPath('coccoc', [yandex, coccoc]), coccoc)
  check('Giá trị sai kiểu', pickRegistryPath('chrome', [1, null, '']), null)

  // Đường dẫn chuẩn đều sai → phải dùng registry thật của máy.
  for (const id of Object.keys(BROWSER_PATHS)) BROWSER_PATHS[id] = ['C:\\khong\\co.exe']
  const viaRegistry = await detectBrowsers()
  console.log('     Qua registry thật:', viaRegistry.map((b) => `${b.id}=${b.exePath}`).join(' | '))

  // PowerShell không chạy được.
  for (const key of Object.keys(process.env)) if (/^path$/i.test(key)) process.env[key] = dir
  const installed = (list, id) => list.find((b) => b.id === id)?.installed
  globalThis.__db.clear()
  check('PowerShell lỗi, chưa có kết quả cũ', installed(await detectBrowsers(), 'chrome'), false)
  globalThis.__db.set('chrome', { id: 'chrome', exePath: chrome })
  check('PowerShell lỗi, giữ kết quả cũ', installed(await detectBrowsers(), 'chrome'), true)
  globalThis.__db.set('chrome', { id: 'chrome', exePath: 'C:\\khong\\co.exe' })
  check('PowerShell lỗi, file cũ đã mất', installed(await detectBrowsers(), 'chrome'), false)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
console.log(failed === 0 ? 'TẤT CẢ ĐẠT' : `${failed} ca SAI`)
process.exit(failed === 0 ? 0 : 1)
