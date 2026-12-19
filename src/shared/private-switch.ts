import type { BrowserId } from './types'

/**
 * Cờ mở cửa sổ riêng tư theo trình duyệt (REVIEW D17):
 * Edge bỏ qua --incognito (mở cửa sổ thường, giữ cookie) nên phải --inprivate;
 * Chrome và Cốc Cốc dùng --incognito.
 */
export function privateSwitch(browserId: BrowserId): string {
  return browserId === 'edge' ? '--inprivate' : '--incognito'
}
