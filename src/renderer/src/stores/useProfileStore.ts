import { useMemo } from 'react'
import { create } from 'zustand'
import { EVENTS } from '@shared/ipc'
import { matchesSearch } from '@shared/search'
import type { CreateProfileInput, Profile, ProfileStatus, UpdateProfileInput } from '@shared/types'
import { toastError } from '../lib/errors'
import { STRINGS } from '../lib/strings'
import { useAccountStore } from './useAccountStore'
import { pushToast } from './useToastStore'
import { useUIStore } from './useUIStore'

interface ProfileState {
  profiles: Profile[]
  loading: boolean
  /** Profile đang xoá (file bị khoá thì mất ~2 giây): card khoá nút trong lúc chờ. */
  deletingIds: ReadonlySet<string>
  /** Profile đang đóng (chờ status-changed running=false hoặc timeout 8s): nút Đóng loading. */
  closingIds: ReadonlySet<string>
  /** Trạng thái chạy realtime từ main (S14 registry; S15 polling mở rộng). */
  statuses: Record<string, ProfileStatus>
  /** Profile mồ côi mất forwarder proxy xác thực (S16, C6): badge trên card. */
  proxyLostIds: ReadonlySet<string>
  load: () => Promise<void>
  create: (input: CreateProfileInput) => Promise<Profile>
  update: (id: string, patch: UpdateProfileInput) => Promise<Profile>
  remove: (id: string) => Promise<boolean>
  /** Mở profile; thành công toast + trả true, lỗi toastError + trả false (modal giữ nguyên). */
  launch: (
    profile: Profile,
    browserName: string,
    options: { incognito: boolean; blockLocation: boolean }
  ) => Promise<boolean>
  /** Đóng profile êm qua main (S15); lỗi toastError. */
  close: (profile: Profile) => Promise<void>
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

export const useProfileStore = create<ProfileState>((set, get) => ({
  profiles: [],
  // true ngay từ đầu: lần vẽ đầu tiên hiện skeleton, không nháy "Chưa có profile nào".
  loading: true,
  deletingIds: new Set(),
  closingIds: new Set(),
  statuses: {},
  proxyLostIds: new Set(),

  load: async () => {
    set({ loading: true })
    try {
      set({ profiles: await window.api.profiles.list() })
      // Trạng thái chạy lúc khởi động (profile mở từ trước khi renderer nạp lại).
      try {
        const statuses = await window.api.profiles.statuses()
        set({ statuses })
        // Mất proxy xác thực (C6): event có thể đã phát trước khi renderer
        // subscribe → toast + badge dựa vào statuses, không toast trùng.
        for (const status of Object.values(statuses)) {
          if (status.proxyLost) markProxyLost(status.profileId)
        }
      } catch (err) {
        console.error('[profiles] Không đọc được trạng thái chạy:', err)
      }
    } catch (err) {
      toastError(err)
    } finally {
      set({ loading: false })
    }
  },

  create: async (input) => {
    try {
      const profile = await window.api.profiles.create(input)
      // Cập nhật cục bộ, không reload toàn bộ danh sách.
      set({ profiles: [profile, ...get().profiles] })
      return profile
    } catch (err) {
      if (!isValidationError(err)) toastError(err)
      throw err
    }
  },

  update: async (id, patch) => {
    try {
      const profile = await window.api.profiles.update(id, patch)
      set({
        profiles: get().profiles.map((item) => (item.id === id ? profile : item))
      })
      return profile
    } catch (err) {
      if (!isValidationError(err)) toastError(err)
      throw err
    }
  },

  remove: async (id) => {
    if (get().deletingIds.has(id)) return false
    set({ deletingIds: new Set(get().deletingIds).add(id) })
    try {
      await window.api.profiles.delete(id)
      set({ profiles: get().profiles.filter((item) => item.id !== id) })
      return true
    } catch (err) {
      // Xoá thất bại: giữ nguyên state nên card không biến mất.
      toastError(err)
      return false
    } finally {
      const deletingIds = new Set(get().deletingIds)
      deletingIds.delete(id)
      set({ deletingIds })
    }
  },

  launch: async (profile, browserName, options) => {
    try {
      const { pid } = await window.api.profiles.launch({
        profileId: profile.id,
        incognito: options.incognito,
        blockLocation: options.blockLocation
      })
      // Mở lại qua forwarder mới: hết mất proxy (C6).
      if (get().proxyLostIds.has(profile.id)) {
        const proxyLostIds = new Set(get().proxyLostIds)
        proxyLostIds.delete(profile.id)
        set({ proxyLostIds })
      }
      // Cập nhật ngay, không chờ event (event status-changed cũng sẽ tới).
      set({
        statuses: {
          ...get().statuses,
          [profile.id]: { profileId: profile.id, running: true, pid }
        },
        profiles: get().profiles.map((item) =>
          item.id === profile.id ? { ...item, lastLaunchedAt: new Date().toISOString() } : item
        )
      })
      pushToast({
        type: 'success',
        title: STRINGS.launch.openedToast(profile.name),
        message: STRINGS.launch.openedDetail(
          browserName,
          pid,
          options.incognito,
          options.blockLocation
        )
      })
      return true
    } catch (err) {
      toastError(err)
      return false
    }
  },

  close: async (profile) => {
    if (get().closingIds.has(profile.id)) return
    // Ghi dấu user tự bấm Đóng để không toast trùng với profile:closed (gộp 2s).
    userClosedAt.set(profile.id, Date.now())
    set({ closingIds: new Set(get().closingIds).add(profile.id) })
    try {
      const closePromise = window.api.profiles.close(profile.id)
      // Loading tới khi status-changed về running=false hoặc timeout 8s.
      const deadline = Date.now() + 8000
      while (get().statuses[profile.id]?.running === true && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 200))
      }
      await closePromise
    } catch (err) {
      toastError(err)
    } finally {
      const closingIds = new Set(get().closingIds)
      closingIds.delete(profile.id)
      set({ closingIds })
    }
  }
}))

/** Thời điểm user tự bấm Đóng theo profile — chống toast trùng với profile:closed. */
const userClosedAt = new Map<string, number>()

/** Đánh dấu mất proxy + toast warning đúng 1 lần cho mỗi profile (C6). */
function markProxyLost(profileId: string): void {
  const state = useProfileStore.getState()
  if (state.proxyLostIds.has(profileId)) return
  useProfileStore.setState({ proxyLostIds: new Set(state.proxyLostIds).add(profileId) })
  const profile = state.profiles.find((item) => item.id === profileId)
  if (profile) {
    pushToast({ type: 'warning', title: STRINGS.profile.proxyLostToast(profile.name) })
  }
}

// Realtime: main báo mỗi khi profile mở/đóng (monitor polling ở S15).
window.api.on(EVENTS.profileStatusChanged, (status) => {
  useProfileStore.setState((state) => ({
    statuses: { ...state.statuses, [status.profileId]: status }
  }))
  if (!status.running && useProfileStore.getState().proxyLostIds.has(status.profileId)) {
    const proxyLostIds = new Set(useProfileStore.getState().proxyLostIds)
    proxyLostIds.delete(status.profileId)
    useProfileStore.setState({ proxyLostIds })
  }
})

// Profile mồ côi mất forwarder proxy xác thực (S16, C6) → toast + badge.
window.api.on(EVENTS.profileProxyLost, ({ profileId }) => {
  markProxyLost(profileId)
})

// Profile đóng (kể cả user tự tắt cửa sổ browser) → toast info, trừ khi
// chính user vừa bấm Đóng trong 2s (không toast trùng).
window.api.on(EVENTS.profileClosed, ({ profileId }) => {
  const closedByUserAt = userClosedAt.get(profileId)
  const closingByUser = useProfileStore.getState().closingIds.has(profileId)
  if (closingByUser || (closedByUserAt !== undefined && Date.now() - closedByUserAt < 2000)) {
    userClosedAt.delete(profileId)
    return
  }
  const profile = useProfileStore.getState().profiles.find((item) => item.id === profileId)
  if (profile) {
    pushToast({ type: 'info', title: STRINGS.profile.closedToast(profile.name) })
  }
})

/**
 * Danh sách đã lọc theo trình duyệt / trạng thái / từ khoá.
 * Tìm kiếm qua matchesSearch dùng chung (AGENTS 4b.2): bỏ dấu, đ→d,
 * "%" chỉ là ký tự thường chứ không phải wildcard như SQL LIKE.
 */
export function useFilteredProfiles(): Profile[] {
  const profiles = useProfileStore((state) => state.profiles)
  const statuses = useProfileStore((state) => state.statuses)
  const activeBrowser = useUIStore((state) => state.activeBrowser)
  const statusFilter = useUIStore((state) => state.statusFilter)
  const sourceFilter = useUIStore((state) => state.sourceFilter)
  const accounts = useAccountStore((state) => state.accounts.app)
  const search = useUIStore((state) => state.search)

  return useMemo(
    () =>
      // Nguồn "Trình duyệt gốc" ẩn hết profile App (S21).
      sourceFilter === 'native'
        ? []
        : profiles.filter((profile) => {
            if (activeBrowser !== null && profile.browserId !== activeBrowser) return false
            const running = statuses[profile.id]?.running === true
            if (statusFilter === 'running' && !running) return false
            if (statusFilter === 'closed' && running) return false
            return matchesSearch(
              search,
              profile.name,
              profile.notes,
              ...(accounts[profile.id] ?? [])
            )
          }),
    [profiles, statuses, activeBrowser, statusFilter, sourceFilter, search, accounts]
  )
}
