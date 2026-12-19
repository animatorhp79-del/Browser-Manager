import { useMemo } from 'react'
import { create } from 'zustand'
import { EVENTS } from '@shared/ipc'
import { matchesSearch } from '@shared/search'
import type { CreateProfileInput, Profile, ProfileStatus, UpdateProfileInput } from '@shared/types'
import { toastError } from '../lib/errors'
import { STRINGS } from '../lib/strings'
import { pushToast } from './useToastStore'
import { useUIStore } from './useUIStore'

interface ProfileState {
  profiles: Profile[]
  loading: boolean
  /** Profile đang xoá (file bị khoá thì mất ~2 giây): card khoá nút trong lúc chờ. */
  deletingIds: ReadonlySet<string>
  /** Trạng thái chạy realtime từ main (S14 registry; S15 polling mở rộng). */
  statuses: Record<string, ProfileStatus>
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
  statuses: {},

  load: async () => {
    set({ loading: true })
    try {
      set({ profiles: await window.api.profiles.list() })
      // Trạng thái chạy lúc khởi động (profile mở từ trước khi renderer nạp lại).
      try {
        set({ statuses: await window.api.profiles.statuses() })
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
  }
}))

// Realtime: main báo mỗi khi profile mở/đóng (child exit ở S14, polling ở S15).
window.api.on(EVENTS.profileStatusChanged, (status) => {
  useProfileStore.setState((state) => ({
    statuses: { ...state.statuses, [status.profileId]: status }
  }))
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
  const search = useUIStore((state) => state.search)

  return useMemo(
    () =>
      profiles.filter((profile) => {
        if (activeBrowser !== null && profile.browserId !== activeBrowser) return false
        const running = statuses[profile.id]?.running === true
        if (statusFilter === 'running' && !running) return false
        if (statusFilter === 'closed' && running) return false
        return matchesSearch(search, profile.name, profile.notes)
      }),
    [profiles, statuses, activeBrowser, statusFilter, search]
  )
}
