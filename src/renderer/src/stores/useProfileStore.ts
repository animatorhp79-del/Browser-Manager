import { useMemo } from 'react'
import { create } from 'zustand'
import { matchesSearch } from '@shared/search'
import type { CreateProfileInput, Profile, ProfileStatus, UpdateProfileInput } from '@shared/types'
import { toastError } from '../lib/errors'
import { useUIStore } from './useUIStore'

interface ProfileState {
  profiles: Profile[]
  loading: boolean
  /** Trạng thái chạy realtime — S15 nối process monitor, tạm thời rỗng. */
  statuses: Record<string, ProfileStatus>
  load: () => Promise<void>
  create: (input: CreateProfileInput) => Promise<Profile>
  update: (id: string, patch: UpdateProfileInput) => Promise<Profile>
  remove: (id: string) => Promise<boolean>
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
  loading: false,
  statuses: {},

  load: async () => {
    set({ loading: true })
    try {
      set({ profiles: await window.api.profiles.list() })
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
    try {
      await window.api.profiles.delete(id)
      set({ profiles: get().profiles.filter((item) => item.id !== id) })
      return true
    } catch (err) {
      // Xoá thất bại: giữ nguyên state nên card không biến mất.
      toastError(err)
      return false
    }
  }
}))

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
