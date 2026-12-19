import { create } from 'zustand'

export interface ConfirmOptions {
  title: string
  message?: string
  confirmText?: string
  cancelText?: string
  /** true: nút xác nhận màu danger và focus mặc định ở nút Huỷ (an toàn). */
  danger?: boolean
}

export interface ActiveConfirm extends ConfirmOptions {
  id: string
}

interface QueuedConfirm {
  options: ConfirmOptions
  resolve: (ok: boolean) => void
}

interface ConfirmState {
  /** Giữ lại nội dung sau khi đóng để Modal còn chạy hiệu ứng đóng; xem `open` để biết đang mở. */
  current: ActiveConfirm | null
  open: boolean
  confirm: (options: ConfirmOptions) => Promise<boolean>
  resolveCurrent: (ok: boolean) => void
}

// Cách chọn khi confirm() được gọi lúc đang có confirm khác mở: XẾP HÀNG.
// Cái cũ không bị resolve false oan; hộp tiếp theo hiện sau khi hộp hiện
// tại đóng xong (chờ hiệu ứng đóng của Modal ~200ms rồi mới hiện).
const queue: QueuedConfirm[] = []
let pendingResolve: ((ok: boolean) => void) | null = null
let promoting = false

export const useConfirmStore = create<ConfirmState>((set, get) => {
  const promoteNext = (): void => {
    const next = queue.shift()
    // Đã qua giai đoạn chờ: confirm() gọi tiếp sẽ xếp hàng vì open = true,
    // không được giữ promoting=true kẻo mọi confirm sau bị kẹt trong hàng đợi.
    promoting = false
    if (!next) return
    pendingResolve = next.resolve
    set({ current: { ...next.options, id: crypto.randomUUID() }, open: true })
  }

  return {
    current: null,
    open: false,

    confirm: (options) =>
      new Promise<boolean>((resolve) => {
        if (get().open || promoting) {
          queue.push({ options, resolve })
          return
        }
        pendingResolve = resolve
        set({ current: { ...options, id: crypto.randomUUID() }, open: true })
      }),

    resolveCurrent: (ok) => {
      if (!get().open) return
      const resolve = pendingResolve
      pendingResolve = null
      set({ open: false })
      // Promise LUÔN resolve, kể cả Esc/backdrop (ok=false).
      resolve?.(ok)
      if (queue.length > 0) {
        promoting = true
        setTimeout(promoteNext, 220)
      }
    }
  }
})

/** API dạng promise dùng ngoài component: const ok = await confirm({...}) */
export function confirm(options: ConfirmOptions): Promise<boolean> {
  return useConfirmStore.getState().confirm(options)
}
