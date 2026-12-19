import { create } from 'zustand'
import { toastError } from '../lib/errors'
import type { Proxy, ProxyInput, ProxyTestResult } from '@shared/types'

export interface OpenProxyManagerOptions {
  /** Mở thẳng form tạo mới (từ ProfileModal "+ Thêm proxy mới"). */
  createNew?: boolean
  /** Gọi khi tạo mới thành công trong lượt mở này (ProfileModal chọn sẵn proxy mới). */
  onCreated?: (proxy: Proxy) => void
}

interface ProxyState {
  proxies: Proxy[]
  /** Chỉ true ở lần tải đầu; nạp lại (mở modal, test xong) không bật để sidebar khỏi nháy. */
  loading: boolean
  /** Proxy đang chọn trong ProxyManagerModal; null = form tạo mới. */
  selectedId: string | null
  /** Proxy đang test bằng id (testDraft là trạng thái cục bộ của form). */
  testingIds: ReadonlySet<string>
  /**
   * Modal quản lý proxy mở độc lập với useUIStore.modal để chồng được lên
   * ProfileModal mà không làm mất dữ liệu đang nhập ở đó (S13).
   */
  managerOpen: boolean
  /** Tăng mỗi lần mở modal — form mount lại sạch theo key này. */
  managerOpenId: number
  onCreated: ((proxy: Proxy) => void) | null
  load: () => Promise<void>
  create: (input: ProxyInput) => Promise<Proxy>
  update: (id: string, patch: ProxyInput) => Promise<Proxy>
  remove: (id: string) => Promise<{ affectedProfiles: number }>
  test: (id: string) => Promise<ProxyTestResult>
  select: (id: string | null) => void
  openManager: (options?: OpenProxyManagerOptions) => void
  closeManager: () => void
}

/** Lỗi validation do form hiển thị dưới đúng field, không bắn toast trùng. */
function isValidationError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 'VALIDATION_ERROR'
  )
}

export const useProxyStore = create<ProxyState>((set, get) => ({
  proxies: [],
  // true ngay từ đầu để sidebar hiện skeleton số đếm proxy ở lần tải đầu (S18).
  loading: true,
  selectedId: null,
  testingIds: new Set(),
  managerOpen: false,
  managerOpenId: 0,
  onCreated: null,

  load: async () => {
    try {
      set({ proxies: await window.api.proxies.list() })
    } catch (err) {
      // Tải lỗi → toast và giữ danh sách cũ (trả [] thì card/modal báo nhầm
      // "proxy không còn tồn tại").
      toastError(err)
    } finally {
      set({ loading: false })
    }
  },

  create: async (input) => {
    try {
      const proxy = await window.api.proxies.create(input)
      // DB sắp xếp created_at DESC nên proxy mới đứng đầu danh sách.
      set({ proxies: [proxy, ...get().proxies], selectedId: proxy.id })
      return proxy
    } catch (err) {
      if (!isValidationError(err)) toastError(err)
      throw err
    }
  },

  update: async (id, patch) => {
    try {
      const proxy = await window.api.proxies.update(id, patch)
      set({ proxies: get().proxies.map((item) => (item.id === id ? proxy : item)) })
      return proxy
    } catch (err) {
      if (!isValidationError(err)) toastError(err)
      throw err
    }
  },

  remove: async (id) => {
    try {
      const result = await window.api.proxies.delete(id)
      set({
        proxies: get().proxies.filter((item) => item.id !== id),
        selectedId: get().selectedId === id ? null : get().selectedId
      })
      return result
    } catch (err) {
      toastError(err)
      throw err
    }
  },

  test: async (id) => {
    set({ testingIds: new Set(get().testingIds).add(id) })
    try {
      const result = await window.api.proxies.test(id)
      // Nạp lại danh sách để chấm xanh/đỏ + lastTest đúng bản main vừa lưu,
      // thay vì tự gán kết quả (kết quả có thể là của cấu hình cũ nếu proxy
      // bị sửa trong lúc test — ghi chú S12).
      await get().load()
      return result
    } catch (err) {
      toastError(err)
      throw err
    } finally {
      const testingIds = new Set(get().testingIds)
      testingIds.delete(id)
      set({ testingIds })
    }
  },

  select: (selectedId) => set({ selectedId }),

  openManager: (options) => {
    const { proxies, selectedId } = get()
    // Mở thường: giữ lựa chọn cũ nếu còn, không thì chọn proxy đầu tiên;
    // chưa có proxy nào hoặc mở tạo mới → form trống.
    const nextSelected =
      options?.createNew === true
        ? null
        : selectedId !== null && proxies.some((proxy) => proxy.id === selectedId)
          ? selectedId
          : (proxies[0]?.id ?? null)
    set({
      managerOpen: true,
      managerOpenId: get().managerOpenId + 1,
      selectedId: nextSelected,
      onCreated: options?.onCreated ?? null
    })
    // Danh sách có thể cũ (proxy tạo qua nơi khác) — nạp lại khi mở.
    void get().load()
  },

  closeManager: () => set({ managerOpen: false, onCreated: null })
}))
