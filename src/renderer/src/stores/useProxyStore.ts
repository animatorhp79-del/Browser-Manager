import { create } from 'zustand'
import { toastError } from '../lib/errors'
import type { Proxy } from '@shared/types'

interface ProxyState {
  proxies: Proxy[]
  loading: boolean
  load: () => Promise<void>
}

/**
 * Store proxy tối thiểu cho S10 (hiển thị trên card + select trong modal).
 * Tải lỗi → toast và giữ danh sách cũ (trả [] thì card/modal báo nhầm "proxy không còn tồn tại").
 * S13 sẽ mở rộng CRUD.
 */
export const useProxyStore = create<ProxyState>((set) => ({
  proxies: [],
  loading: false,

  load: async () => {
    set({ loading: true })
    try {
      set({ proxies: await window.api.proxies.list() })
    } catch (err) {
      toastError(err)
    } finally {
      set({ loading: false })
    }
  }
}))
