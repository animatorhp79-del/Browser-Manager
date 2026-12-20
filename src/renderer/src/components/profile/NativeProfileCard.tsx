import { memo, useRef, useState, type Ref } from 'react'
import { motion } from 'framer-motion'
import { FileText, Info, Lock, Play, Square } from 'lucide-react'
import { nativeProfileKey, nativeStatusKey } from '@shared/native-profiles'
import type { BrowserInfo, NativeProfile } from '@shared/types'
import { cn } from '../../lib/cn'
import { STRINGS } from '../../lib/strings'
import { useAccountStore } from '../../stores/useAccountStore'
import { isBrowserMissing } from '../../stores/useBrowserStore'
import { useNativeProfileStore } from '../../stores/useNativeProfileStore'
import { useUIStore } from '../../stores/useUIStore'
import { BrowserIcon } from '../BrowserIcon'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { StatusDot } from '../ui/StatusDot'
import { GoogleAccountRow } from './GoogleAccountRow'

export interface NativeProfileCardProps {
  profile: NativeProfile
  browser?: BrowserInfo
  running: boolean
  /** Lưới lớn (>30): tắt layout + exit chỉ mờ dần nhanh (S18). */
  animateLayout?: boolean
  /** React 19: ref là prop thường — AnimatePresence popLayout cần con nhận ref. */
  ref?: Ref<HTMLDivElement>
}

/**
 * Thẻ profile gốc (S21, REVIEW D16): cùng kích thước/kiểu với ProfileCard
 * nhưng KHÔNG có nút Xoá: đó là dữ liệu thật của người dùng. Nút Đóng chỉ đóng
 * cửa sổ của đúng profile này, không tắt trình duyệt (REVIEW D20).
 */
export const NativeProfileCard = memo(function NativeProfileCard({
  profile,
  browser,
  running,
  animateLayout = true,
  ref
}: NativeProfileCardProps): React.JSX.Element {
  const openModal = useUIStore((state) => state.openModal)
  const launch = useNativeProfileStore((state) => state.launch)
  const close = useNativeProfileStore((state) => state.close)
  const emails = useAccountStore(
    (state) => state.accounts.native[nativeProfileKey(profile.browserId, profile.dirName)]
  )
  const closing = useNativeProfileStore((state) =>
    state.closingKeys.has(nativeStatusKey(profile.browserId, profile.dirName))
  )
  const [shiftLaunching, setShiftLaunching] = useState(false)
  const shiftLaunchingRef = useRef(false)
  const browserMissing = browser !== undefined && isBrowserMissing(browser)
  const browserName = browser?.displayName ?? STRINGS.browserNames[profile.browserId]

  return (
    <motion.div
      ref={ref}
      layout={animateLayout}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={animateLayout ? { opacity: 0, scale: 0.96 } : { opacity: 0 }}
      transition={{ duration: animateLayout ? 0.2 : 0.12, ease: [0.16, 1, 0.3, 1] }}
      data-testid="native-profile-card"
      data-browser-id={profile.browserId}
      data-dir-name={profile.dirName}
    >
      <div
        className={cn(
          'group relative h-full overflow-hidden rounded-lg border bg-[var(--bg-elevated)] p-4',
          'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md',
          running
            ? 'border-[color-mix(in_srgb,var(--success)_40%,transparent)]'
            : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
        )}
      >
        {running && (
          <div
            aria-hidden="true"
            className="absolute bottom-3 left-0 top-3 w-[3px] rounded-r-sm bg-[var(--success)]"
          />
        )}

        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[var(--bg-surface)]">
            <BrowserIcon id={profile.browserId} size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <h3 title={profile.name} className="truncate text-lg font-semibold">
              {profile.name}
            </h3>
            <div className="flex min-w-0 items-center gap-1.5">
              <p className="truncate text-sm text-[var(--text-muted)]">{browserName}</p>
              <Badge variant="info" className="shrink-0">
                {STRINGS.native.badgeNative}
              </Badge>
            </div>
          </div>
          <StatusDot running={running} />
        </div>

        <GoogleAccountRow browserId={profile.browserId} emails={emails} />

        <div className="mt-2 flex items-center gap-2 text-sm text-[var(--text-muted)]">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 truncate" title={STRINGS.native.proxyLocked}>
            {STRINGS.native.proxyLocked}
          </span>
        </div>

        <div className="mt-2 flex min-h-[34px] items-start gap-2 text-sm text-[var(--text-secondary)]">
          <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          {profile.notes !== '' ? (
            <p title={profile.notes} className="line-clamp-2 min-w-0 break-words">
              {profile.notes}
            </p>
          ) : (
            <p className="text-[var(--text-muted)]">{STRINGS.native.noNotes}</p>
          )}
        </div>

        <div className="mt-4 flex items-center gap-2">
          {running ? (
            <Button
              variant="danger"
              leftIcon={<Square className="h-3.5 w-3.5" />}
              loading={closing}
              title={STRINGS.native.closeHint}
              onClick={() => void close(profile)}
              className="flex-1"
            >
              {STRINGS.profile.close}
            </Button>
          ) : (
            <Button
              variant="native"
              leftIcon={<Play className="h-3.5 w-3.5" />}
              loading={shiftLaunching}
              disabled={browserMissing}
              title={
                browserMissing ? STRINGS.profile.browserNotInstalled : STRINGS.native.shiftClickHint
              }
              onClick={(event) => {
                // Shift+bấm: mở ngay cửa sổ thường, bỏ qua modal.
                if (event.shiftKey) {
                  if (shiftLaunchingRef.current) return
                  shiftLaunchingRef.current = true
                  setShiftLaunching(true)
                  void launch(profile, browserName, false).finally(() => {
                    shiftLaunchingRef.current = false
                    setShiftLaunching(false)
                  })
                } else {
                  openModal('native-launch', profile)
                }
              }}
              className="flex-1"
            >
              {STRINGS.profile.open}
            </Button>
          )}
          <Button
            variant="ghost"
            leftIcon={<Info className="h-3.5 w-3.5" />}
            disabled={shiftLaunching}
            onClick={() => openModal('native-detail', profile)}
            className="border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            {STRINGS.native.detail}
          </Button>
        </div>
      </div>
    </motion.div>
  )
})
