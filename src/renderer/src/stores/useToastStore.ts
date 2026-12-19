import { create } from 'zustand'

export type ToastType = 'success' | 'info' | 'warning' | 'error'

export interface ToastInput {
  type: ToastType
  title: string
  message?: string
  /** ms tự tắt. Bỏ trống = mặc định theo type; null/0 = không tự tắt. */
  duration?: number | null
}

export interface Toast {
  id: string
  type: ToastType
  title: string
  message?: string
  /** ms tự tắt; null = không tự tắt (error mặc định). */
  duration: number | null
}

const DEFAULT_DURATION: Record<ToastType, number | null> = {
  success: 4000,
  info: 4000,
  warning: 6000,
  error: null
}

const MAX_TOASTS = 5

interface TimerState {
  handle: ReturnType<typeof setTimeout> | null
  /** Thời điểm sẽ tắt (Date.now() + còn lại); null khi đang tạm dừng. */
  deadline: number | null
  remaining: number
}

// Timer nằm ngoài state Zustand: không cần re-render khi đếm giờ,
// chỉ danh sách toast mới là state hiển thị.
const timers = new Map<string, TimerState>()

interface ToastState {
  toasts: Toast[]
  push: (input: ToastInput) => string
  dismiss: (id: string) => void
  /** Hover vào toast: tạm dừng đếm giờ. */
  pause: (id: string) => void
  /** Rời chuột: đếm tiếp phần thời gian còn lại. */
  resume: (id: string) => void
}

export const useToastStore = create<ToastState>((set, get) => {
  const clearTimer = (id: string): void => {
    const timer = timers.get(id)
    if (timer?.handle) clearTimeout(timer.handle)
    timers.delete(id)
  }

  const schedule = (id: string, remaining: number): void => {
    const handle = setTimeout(() => get().dismiss(id), remaining)
    timers.set(id, { handle, deadline: Date.now() + remaining, remaining })
  }

  return {
    toasts: [],

    push: (input) => {
      const id = crypto.randomUUID()
      const duration =
        input.duration === undefined
          ? DEFAULT_DURATION[input.type]
          : input.duration === null || input.duration <= 0
            ? null
            : input.duration
      const toast: Toast = {
        id,
        type: input.type,
        title: input.title,
        message: input.message,
        duration
      }
      // Tối đa 5: quá thì bỏ cái cũ nhất (kể cả timer của nó).
      const next = [...get().toasts, toast]
      while (next.length > MAX_TOASTS) {
        const removed = next.shift()
        if (removed) clearTimer(removed.id)
      }
      set({ toasts: next })
      if (duration !== null) schedule(id, duration)
      return id
    },

    dismiss: (id) => {
      clearTimer(id)
      if (get().toasts.some((toast) => toast.id === id)) {
        set({ toasts: get().toasts.filter((toast) => toast.id !== id) })
      }
    },

    pause: (id) => {
      const timer = timers.get(id)
      if (!timer || timer.deadline === null) return
      const remaining = Math.max(0, timer.deadline - Date.now())
      if (timer.handle) clearTimeout(timer.handle)
      timers.set(id, { handle: null, deadline: null, remaining })
    },

    resume: (id) => {
      const timer = timers.get(id)
      if (!timer || timer.deadline !== null) return
      if (!get().toasts.some((toast) => toast.id === id)) {
        timers.delete(id)
        return
      }
      schedule(id, timer.remaining)
    }
  }
})

/** Bắn toast ngoài component (helper dùng chung). */
export function pushToast(input: ToastInput): string {
  return useToastStore.getState().push(input)
}
