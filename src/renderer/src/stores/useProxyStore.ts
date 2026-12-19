import { create } from 'zustand'
import type { Proxy } from '@shared/types'

interface ProxyState {
  proxies: Proxy[]
  loading: boolean
  load: () => Promise<void>
}

/**
 * Store proxy tối thiểu cho S10 (hiển thị trên card + select trong modal).
 * proxies:* chưa có tới S11 nên load() bắt lỗi im lặng, proxies = [].
 * S13 sẽ mở rộng CRUD.
 */
export const useProxyStore = create<ProxyState>((set) => ({
  proxies: [],
  loading: false,

  load: async () => {
    set({ loading: true })
    try {
      set({ proxies: await window.api.proxies.list() })
    } catch {
      set({ proxies: [] })
    } finally {
      set({ loading: false })
    }
  }
}))
