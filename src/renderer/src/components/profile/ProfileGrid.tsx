import { useCallback, useMemo, useRef } from 'react'
import { AnimatePresence } from 'framer-motion'
import { Layers, Plus, SearchX } from 'lucide-react'
import { nativeStatusKey } from '@shared/native-profiles'
import type { Profile } from '@shared/types'
import { STRINGS } from '../../lib/strings'
import { useBrowserStore } from '../../stores/useBrowserStore'
import { confirm } from '../../stores/useConfirmStore'
import {
  useFilteredNativeProfiles,
  useNativeProfileStore
} from '../../stores/useNativeProfileStore'
import { useFilteredProfiles, useProfileStore } from '../../stores/useProfileStore'
import { useProxyStore } from '../../stores/useProxyStore'
import { pushToast } from '../../stores/useToastStore'
import { useUIStore } from '../../stores/useUIStore'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Skeleton } from '../ui/Skeleton'
import { NativeProfileCard } from './NativeProfileCard'
import { ProfileCard } from './ProfileCard'

const GRID_CLASS = 'grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4'

function SkeletonCard(): React.JSX.Element {
  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 rounded-md" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      </div>
      <Skeleton className="mt-4 h-3 w-1/2" />
      <Skeleton className="mt-2 h-3 w-2/5" />
      <Skeleton className="mt-2 h-3 w-3/4" />
      <Skeleton className="mt-5 h-9 w-full" />
    </div>
  )
}

/**
 * Lưới profile (UI_SPEC 6.1 + 7.1): loading skeleton, 2 dạng EmptyState,
 * xoá qua ConfirmDialog danger (REVIEW C1).
 */
export function ProfileGrid(): React.JSX.Element {
  const profiles = useProfileStore((state) => state.profiles)
  const loading = useProfileStore((state) => state.loading)
  const statuses = useProfileStore((state) => state.statuses)
  const deletingIds = useProfileStore((state) => state.deletingIds)
  const remove = useProfileStore((state) => state.remove)
  const filtered = useFilteredProfiles()
  const nativeProfiles = useNativeProfileStore((state) => state.profiles)
  const nativeRunning = useNativeProfileStore((state) => state.running)
  const nativeLoaded = useNativeProfileStore((state) => state.loaded)
  const filteredNative = useFilteredNativeProfiles()
  const browsers = useBrowserStore((state) => state.browsers)
  const proxies = useProxyStore((state) => state.proxies)
  const openModal = useUIStore((state) => state.openModal)
  const clearFilters = useUIStore((state) => state.clearFilters)

  const proxyById = useMemo(() => new Map(proxies.map((proxy) => [proxy.id, proxy])), [proxies])
  const browserById = useMemo(
    () => new Map(browsers.map((browser) => [browser.id, browser])),
    [browsers]
  )

  // Chặn bấm xoá 2 lần liên tiếp xếp 2 hộp xác nhận cho cùng một profile (S18).
  // useCallback để onDelete ổn định, ProfileCard memo mới có tác dụng.
  const confirmingDeleteRef = useRef<ReadonlySet<string>>(new Set())
  const handleDelete = useCallback(
    async (profile: Profile): Promise<void> => {
      if (confirmingDeleteRef.current.has(profile.id)) return
      confirmingDeleteRef.current = new Set(confirmingDeleteRef.current).add(profile.id)
      try {
        const ok = await confirm({
          title: STRINGS.profile.deleteTitle(profile.name),
          message: STRINGS.profile.deleteMessage,
          confirmText: STRINGS.profile.deleteConfirm,
          danger: true
        })
        if (!ok) return
        // remove() tự toast lỗi và giữ card khi xoá thất bại.
        if (await remove(profile.id)) {
          pushToast({ type: 'warning', title: STRINGS.profile.deletedToast(profile.name) })
        }
      } finally {
        const next = new Set(confirmingDeleteRef.current)
        next.delete(profile.id)
        confirmingDeleteRef.current = next
      }
    },
    [remove]
  )

  // Chờ cả 2 nguồn: profile gốc đọc xong sau thì không nháy "Chưa có profile nào".
  if ((loading || !nativeLoaded) && profiles.length === 0 && nativeProfiles.length === 0) {
    return (
      <div className={GRID_CLASS} aria-busy="true">
        {Array.from({ length: 6 }, (_, index) => (
          <SkeletonCard key={index} />
        ))}
      </div>
    )
  }

  // Chưa có profile App nhưng có profile gốc → hiện lưới, không hiện rỗng (S21).
  if (profiles.length === 0 && nativeProfiles.length === 0) {
    return (
      <EmptyState
        icon={<Layers />}
        title={STRINGS.profile.emptyTitle}
        description={STRINGS.profile.emptyDescription}
        action={
          <Button
            leftIcon={<Plus className="h-4 w-4" />}
            title={STRINGS.shortcuts.createProfile}
            onClick={() => openModal('profile-create')}
          >
            {STRINGS.profile.createFirst}
          </Button>
        }
      />
    )
  }

  if (filtered.length === 0 && filteredNative.length === 0) {
    return (
      <EmptyState
        icon={<SearchX />}
        title={STRINGS.profile.noMatchTitle}
        description={STRINGS.profile.noMatchDescription}
        action={
          <Button variant="ghost" onClick={clearFilters}>
            {STRINGS.profile.clearFilter}
          </Button>
        }
      />
    )
  }

  return (
    <div className={GRID_CLASS}>
      <AnimatePresence mode="popLayout">
        {filtered.map((profile) => (
          <ProfileCard
            key={profile.id}
            profile={profile}
            proxy={profile.proxyId !== null ? proxyById.get(profile.proxyId) : undefined}
            browser={browserById.get(profile.browserId)}
            running={statuses[profile.id]?.running === true}
            deleting={deletingIds.has(profile.id)}
            animateLayout={profiles.length + nativeProfiles.length <= 30}
            // Truyền thẳng (không bọc hàm inline), không thì memo của card mất tác dụng.
            onDelete={handleDelete}
          />
        ))}
        {filteredNative.map((profile) => (
          <NativeProfileCard
            key={`native:${profile.browserId}:${profile.dirName}`}
            profile={profile}
            browser={browserById.get(profile.browserId)}
            running={nativeRunning.has(nativeStatusKey(profile.browserId, profile.dirName))}
            animateLayout={profiles.length + nativeProfiles.length <= 30}
          />
        ))}
      </AnimatePresence>
    </div>
  )
}
