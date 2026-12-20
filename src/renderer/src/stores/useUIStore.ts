import { create } from 'zustand'
import type { BrowserId, Theme } from '@shared/types'
import { toastError } from '../lib/errors'

export type StatusFilter = 'all' | 'running' | 'closed'

/** Nguồn profile (S21): profile App, profile gốc của trình duyệt, hay cả hai. */
export type SourceFilter = 'all' | 'app' | 'native'

export type ModalType =
  | 'none'
  | 'profile-create'
  | 'profile-edit'
  | 'launch'
  | 'native-launch'
  | 'native-detail'
  | 'proxy'
  | 'settings'

export interface ModalState {
  type: ModalType
  payload?: unknown
  /** Tăng mỗi lần mở — dùng làm key để form luôn mount mới, kể cả khi mở lại lúc đang chạy hiệu ứng đóng. */
  openId: number
}

interface UIState {
  theme: Theme
  activeBrowser: BrowserId | null
  search: string
  statusFilter: StatusFilter
  sourceFilter: SourceFilter
  /** Che email trên thẻ. true tới khi đọc xong cài đặt để không lộ email lúc khởi động. */
  hideEmails: boolean
  modal: ModalState
  toggleHideEmails: () => Promise<void>
  syncTheme: () => Promise<void>
  setTheme: (theme: Theme) => Promise<void>
  toggleTheme: () => Promise<void>
  setActiveBrowser: (browser: BrowserId | null) => void
  setSearch: (search: string) => void
  setStatusFilter: (filter: StatusFilter) => void
  setSourceFilter: (filter: SourceFilter) => void
  clearFilters: () => void
  openModal: (type: Exclude<ModalType, 'none'>, payload?: unknown) => void
  closeModal: () => void
}

/** Áp theme lên <html>: light dùng data-theme="light", dark là mặc định :root. */
export function applyTheme(theme: Theme): void {
  if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light')
  else document.documentElement.removeAttribute('data-theme')
}

// Chỉ lượt đổi theme mới nhất mới được hoàn tác khi setSettings lỗi,
// tránh lượt cũ ghi đè lựa chọn mới hơn của người dùng.
let themeRequest = 0
// Theme đã chắc chắn nằm trong DB. Hoàn tác về đây chứ không về "theme ngay trước đó":
// bấm 2 lần liên tiếp mà cả 2 lượt ghi đều lỗi thì theme ngay trước đó chưa từng được lưu.
let savedTheme: Theme = window.api.initialTheme

export const useUIStore = create<UIState>((set, get) => ({
  // initialTheme do main đọc từ DB và truyền qua preload (REVIEW D10),
  // nên theme đúng ngay từ lần render đầu, không nháy màu.
  theme: window.api.initialTheme,
  activeBrowser: null,
  search: '',
  statusFilter: 'all',
  sourceFilter: 'all',
  hideEmails: true,
  modal: { type: 'none', openId: 0 },

  syncTheme: async () => {
    const request = themeRequest
    try {
      const settings = await window.api.app.getSettings()
      set({ hideEmails: settings.hideEmails })
      // Người dùng đã đổi theme trong lúc chờ → giá trị vừa đọc là cũ, bỏ qua.
      if (request !== themeRequest) return
      savedTheme = settings.theme
      if (settings.theme !== get().theme) {
        applyTheme(settings.theme)
        set({ theme: settings.theme })
      }
    } catch (err) {
      console.error('[theme] Không đọc được cài đặt giao diện:', err)
    }
  },

  setTheme: async (theme) => {
    if (theme === get().theme) return
    const request = ++themeRequest
    // Cập nhật DOM ngay cho cảm giác tức thì, rồi mới ghi DB.
    applyTheme(theme)
    set({ theme })
    try {
      await window.api.app.setSettings({ theme })
      savedTheme = theme
    } catch (err) {
      // Báo lỗi bằng toast (S08); theme quay về cũ cả DOM lẫn store.
      console.error('[theme] Không lưu được giao diện, quay về theme cũ:', err)
      toastError(err)
      if (request === themeRequest) {
        applyTheme(savedTheme)
        set({ theme: savedTheme })
      }
    }
  },

  toggleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
  toggleHideEmails: async () => {
    const hideEmails = !get().hideEmails
    set({ hideEmails })
    try {
      await window.api.app.setSettings({ hideEmails })
    } catch (err) {
      // Vẫn áp dụng cho phiên này, chỉ là không nhớ được cho lần sau.
      toastError(err)
    }
  },
  setActiveBrowser: (activeBrowser) => set({ activeBrowser }),
  setSearch: (search) => set({ search }),
  setStatusFilter: (statusFilter) => set({ statusFilter }),
  setSourceFilter: (sourceFilter) => set({ sourceFilter }),
  clearFilters: () =>
    set({ activeBrowser: null, search: '', statusFilter: 'all', sourceFilter: 'all' }),
  openModal: (type, payload) => set({ modal: { type, payload, openId: get().modal.openId + 1 } }),
  closeModal: () => set({ modal: { type: 'none', openId: get().modal.openId } })
}))
