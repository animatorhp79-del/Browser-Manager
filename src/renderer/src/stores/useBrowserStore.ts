import { create } from 'zustand'
import { EVENTS } from '@shared/ipc'
import type { BrowserInfo } from '@shared/types'

interface BrowserState {
  browsers: BrowserInfo[]
  loading: boolean
  load: () => Promise<void>
  /** Kiểm tra lại browser (Settings S17): trả danh sách mới, lỗi ném ra cho caller toast. */
  redetect: () => Promise<BrowserInfo[]>
}

/**
 * Chắc chắn chưa cài: đã dò xong và không thấy. Lần mở app đầu tiên DB mới seed
 * installed=0 nhưng chưa dò (lastCheckedAt null) thì chưa được cảnh báo.
 */
export function isBrowserMissing(browser: BrowserInfo): boolean {
  return !browser.installed && browser.lastCheckedAt !== null
}

export const useBrowserStore = create<BrowserState>((set) => ({
  browsers: [],
  // true ngay từ đầu để sidebar hiện skeleton hàng trình duyệt ở lần tải đầu (S18).
  loading: true,

  load: async () => {
    set({ loading: true })
    try {
      set({ browsers: await window.api.browsers.list() })
    } catch (err) {
      console.error('[browsers] Không đọc được danh sách trình duyệt:', err)
    } finally {
      set({ loading: false })
    }
  },

  redetect: async () => {
    set({ loading: true })
    try {
      const browsers = await window.api.browsers.detect()
      set({ browsers })
      return browsers
    } finally {
      set({ loading: false })
    }
  }
}))

// Detect lúc khởi động chạy song song với hiển thị cửa sổ; main gửi
// browsers:updated khi xong nên UI không kẹt ở trạng thái cũ trong DB.
window.api.on(EVENTS.browsersUpdated, (browsers) => {
  useBrowserStore.setState({ browsers })
})
