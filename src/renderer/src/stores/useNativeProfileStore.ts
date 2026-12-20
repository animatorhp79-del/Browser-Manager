import { useMemo } from 'react'
import { create } from 'zustand'
import { EVENTS } from '@shared/ipc'
import { nativeProfileKey, nativeStatusKey } from '@shared/native-profiles'
import { matchesSearch } from '@shared/search'
import type { BrowserId, NativeProfile } from '@shared/types'
import { toastError } from '../lib/errors'
import { STRINGS } from '../lib/strings'
import { useAccountStore } from './useAccountStore'
import { pushToast } from './useToastStore'
import { useUIStore } from './useUIStore'

interface NativeProfileState {
  profiles: NativeProfile[]
  unreadable: BrowserId[]
  /** Khoá (nativeStatusKey) các profile gốc đang có cửa sổ mở. */
  running: ReadonlySet<string>
  /** true sau lượt nạp đầu (kể cả lỗi): trước đó chưa được kết luận "chưa có profile nào". */
  loaded: boolean
  load: () => Promise<void>
  /** Mở profile gốc; thành công toast + true, lỗi toastError + false (modal giữ nguyên). */
  launch: (profile: NativeProfile, browserName: string, incognito: boolean) => Promise<boolean>
  /** Khoá (nativeStatusKey) các profile gốc đang được đóng. */
  closingKeys: ReadonlySet<string>
  close: (profile: NativeProfile) => Promise<void>
  /** Lưu ghi chú; lỗi validation ném lại cho form, lỗi khác toastError. */
  updateNotes: (profile: NativeProfile, notes: string) => Promise<void>
}

// Lượt nạp đang chạy: lượt chồng nhau bị bỏ qua (focus liên tục không xếp hàng).
let loadInFlight = false
// Tình trạng unreadable lần trước: chỉ toast khi tình trạng ĐỔI, không lặp mỗi lần focus.
let lastUnreadableKey = ''

function isValidationError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 'VALIDATION_ERROR'
  )
}

export const useNativeProfileStore = create<NativeProfileState>((set, get) => ({
  profiles: [],
  unreadable: [],
  running: new Set(),
  closingKeys: new Set(),
  loaded: false,

  load: async () => {
    if (loadInFlight) return
    loadInFlight = true
    try {
      const result = await window.api.profiles.listNative()
      set({
        profiles: result.profiles,
        unreadable: result.unreadable,
        running: new Set(result.running)
      })
      const key = [...result.unreadable].sort().join(',')
      if (key !== lastUnreadableKey) {
        lastUnreadableKey = key
        if (result.unreadable.length > 0) {
          const names = result.unreadable
            .map((browserId) => STRINGS.browserNames[browserId])
            .join(', ')
          pushToast({ type: 'warning', title: STRINGS.native.unreadableToast(names) })
        }
      }
    } catch (err) {
      // Lỗi phần profile gốc không được làm hỏng danh sách profile App:
      // giữ nguyên danh sách cũ, chỉ ghi console.
      console.error('[native] Không đọc được profile gốc:', err)
    } finally {
      loadInFlight = false
      if (!get().loaded) set({ loaded: true })
    }
  },

  launch: async (profile, browserName, incognito) => {
    try {
      await window.api.profiles.launchNative({
        browserId: profile.browserId,
        dirName: profile.dirName,
        incognito
      })
      set({
        profiles: get().profiles.map((item) =>
          item.browserId === profile.browserId && item.dirName === profile.dirName
            ? { ...item, lastLaunchedAt: new Date().toISOString() }
            : item
        )
      })
      pushToast({
        type: 'success',
        title: STRINGS.native.openedToast(profile.name),
        message: STRINGS.native.openedDetail(browserName, incognito)
      })
      return true
    } catch (err) {
      toastError(err)
      return false
    }
  },

  close: async (profile) => {
    const key = nativeStatusKey(profile.browserId, profile.dirName)
    if (get().closingKeys.has(key)) return
    set({ closingKeys: new Set(get().closingKeys).add(key) })
    try {
      // Main quét lại trước khi trả về nên trạng thái trên thẻ đã đúng lúc này.
      await window.api.profiles.closeNative({
        browserId: profile.browserId,
        dirName: profile.dirName
      })
    } catch (err) {
      toastError(err)
    } finally {
      const closingKeys = new Set(get().closingKeys)
      closingKeys.delete(key)
      set({ closingKeys })
    }
  },

  updateNotes: async (profile, notes) => {
    try {
      await window.api.profiles.updateNativeNotes({
        browserId: profile.browserId,
        dirName: profile.dirName,
        notes
      })
      set({
        profiles: get().profiles.map((item) =>
          item.browserId === profile.browserId && item.dirName === profile.dirName
            ? { ...item, notes }
            : item
        )
      })
    } catch (err) {
      if (!isValidationError(err)) toastError(err)
      throw err
    }
  }
}))

// Realtime: main báo toàn bộ danh sách đang mở mỗi khi có thay đổi.
window.api.on(EVENTS.nativeStatusChanged, ({ running }) => {
  useNativeProfileStore.setState({ running: new Set(running) })
})

// Nạp lại khi trình duyệt được kiểm tra lại và khi cửa sổ app được focus lại
// (người dùng có thể vừa đổi tên/tạo profile trong trình duyệt). Chỉ đọc 3
// file Local State nhỏ; không watcher, không polling, không nháy skeleton.
window.api.on(EVENTS.browsersUpdated, () => {
  void useNativeProfileStore.getState().load()
})
window.addEventListener('focus', () => {
  void useNativeProfileStore.getState().load()
})

/**
 * Profile gốc đã lọc theo trình duyệt / nguồn / trạng thái / từ khoá.
 */
export function useFilteredNativeProfiles(): NativeProfile[] {
  const profiles = useNativeProfileStore((state) => state.profiles)
  const running = useNativeProfileStore((state) => state.running)
  const activeBrowser = useUIStore((state) => state.activeBrowser)
  const statusFilter = useUIStore((state) => state.statusFilter)
  const sourceFilter = useUIStore((state) => state.sourceFilter)
  const accounts = useAccountStore((state) => state.accounts.native)
  const search = useUIStore((state) => state.search)

  return useMemo(() => {
    if (sourceFilter === 'app') return []
    return profiles.filter((profile) => {
      if (activeBrowser !== null && profile.browserId !== activeBrowser) return false
      if (statusFilter !== 'all') {
        const isRunning = running.has(nativeStatusKey(profile.browserId, profile.dirName))
        if (isRunning !== (statusFilter === 'running')) return false
      }
      const emails = accounts[nativeProfileKey(profile.browserId, profile.dirName)] ?? []
      return matchesSearch(search, profile.name, profile.notes, ...emails)
    })
  }, [profiles, running, activeBrowser, statusFilter, sourceFilter, search, accounts])
}
