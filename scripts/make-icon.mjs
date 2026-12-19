// Tạo build/icon.ico (16/32/48/64/128/256) + build/icon.png từ SVG:
// ô vuông bo góc gradient #6366F1 → #8B5CF6 + icon Layers (lucide) trắng.
// Chạy: npm run icon. sharp + png-to-ico là devDependency chỉ để tạo icon,
// không đi vào bản đóng gói.
import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import pngToIco from 'png-to-ico'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#6366F1"/>
      <stop offset="1" stop-color="#8B5CF6"/>
    </linearGradient>
  </defs>
  <rect x="8" y="8" width="240" height="240" rx="52" fill="url(#g)"/>
  <g transform="translate(52 52) scale(6.3333)" fill="none" stroke="#FFFFFF"
     stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/>
    <path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/>
    <path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>
  </g>
</svg>`

const sizes = [16, 32, 48, 64, 128, 256]
const pngs = []
for (const size of sizes) {
  pngs.push(await sharp(Buffer.from(svg)).resize(size, size).png().toBuffer())
}
writeFileSync(join(ROOT, 'build', 'icon.ico'), await pngToIco(pngs))
writeFileSync(
  join(ROOT, 'build', 'icon.png'),
  await sharp(Buffer.from(svg)).resize(512, 512).png().toBuffer()
)
console.log(`Đã tạo build/icon.ico (${sizes.join('/')}) và build/icon.png`)
