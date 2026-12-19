import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Khai báo shadow tự đặt trong tailwind.config.js, nếu không twMerge tưởng là màu bóng.
const twMerge = extendTailwindMerge({
  extend: { theme: { shadow: ['glow', 'glow-danger'] } }
})

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
