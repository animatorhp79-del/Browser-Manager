import type { Ref } from 'react'
import { motion } from 'framer-motion'
import { AlertTriangle, FileText, Globe, Play, Settings, Square, Trash2 } from 'lucide-react'
import type { BrowserInfo, Profile, Proxy } from '@shared/types'
import { cn } from '../../lib/cn'
import { STRINGS } from '../../lib/strings'
import { isBrowserMissing } from '../../stores/useBrowserStore'
import { useProfileStore } from '../../stores/useProfileStore'
import { useUIStore } from '../../stores/useUIStore'
import { BrowserIcon } from '../BrowserIcon'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { IconButton } from '../ui/IconButton'
import { ProxyBadge } from '../ui/ProxyBadge'
import { StatusDot } from '../ui/StatusDot'

export interface ProfileCardProps {
  profile: Profile
  /** Proxy của profile; undefined khi không dùng proxy hoặc proxy đã bị xoá. */
  proxy?: Proxy
  browser?: BrowserInfo
  running: boolean
  /** Đang chờ main xoá: khoá mọi nút để không sửa/mở/xoá lần 2. */
  deleting: boolean
  onDelete: (profile: Profile) => void
  /** React 19: ref là prop thường — AnimatePresence popLayout cần con nhận ref. */
  ref?: Ref<HTMLDivElement>
}

/** Thẻ profile (UI_SPEC 5.9 + motion 7.1, REVIEW B4/C9). */
export function ProfileCard({
  profile,
  proxy,
  browser,
  running,
  deleting,
  onDelete,
  ref
}: ProfileCardProps): React.JSX.Element {
  const openModal = useUIStore((state) => state.openModal)
  const launch = useProfileStore((state) => state.launch)
  const close = useProfileStore((state) => state.close)
  const closing = useProfileStore((state) => state.closingIds.has(profile.id))
  const proxyLost = useProfileStore((state) => state.proxyLostIds.has(profile.id))
  const browserMissing = browser !== undefined && isBrowserMissing(browser)
  const browserName = browser?.displayName ?? STRINGS.browserNames[profile.browserId]

  // Hiện cả khi proxy đã bị đổi/xoá: browser đang chạy vẫn trỏ vào forwarder cũ đã mất.
  const proxyLostBadge = proxyLost ? (
    <Badge variant="warning" className="shrink-0">
      <AlertTriangle className="h-3 w-3" />
      <span title={STRINGS.profile.proxyLostHint}>{STRINGS.profile.proxyLostBadge}</span>
    </Badge>
  ) : null

  return (
    <motion.div
      ref={ref}
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      data-testid="profile-card"
      data-profile-id={profile.id}
      aria-busy={deleting || closing || undefined}
    >
      {/* Hover đặt ở thẻ con: framer-motion ghi transform inline lên thẻ ngoài nên
          hover:-translate-y ở đó không có tác dụng, còn transition CSS thì giật với layout. */}
      <div
        className={cn(
          'group relative h-full overflow-hidden rounded-lg border bg-[var(--bg-elevated)] p-4',
          'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md',
          running
            ? 'border-[color-mix(in_srgb,var(--success)_40%,transparent)]'
            : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
          deleting && 'opacity-60'
        )}
      >
        {running && (
          <div
            aria-hidden="true"
            className="absolute bottom-3 left-0 top-3 w-[3px] rounded-r bg-[var(--success)]"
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
            <p className="truncate text-sm text-[var(--text-muted)]">{browserName}</p>
          </div>
          <StatusDot running={running} />
        </div>

        {proxy !== undefined ? (
          <div className="mt-3 flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <Globe className="h-3.5 w-3.5 shrink-0" />
            <span
              title={`${proxy.host}:${proxy.port}`}
              className="min-w-0 truncate font-mono select-text"
            >
              {proxy.host}:{proxy.port}
            </span>
            <ProxyBadge type={proxy.type} className="shrink-0" />
            {proxyLostBadge}
          </div>
        ) : profile.proxyId === null ? (
          <div className="mt-3 flex items-center gap-2 text-sm text-[var(--text-muted)]">
            <Globe className="h-3.5 w-3.5 shrink-0" />
            <span>{STRINGS.profile.noProxy}</span>
            {proxyLostBadge}
          </div>
        ) : proxyLostBadge !== null ? (
          <div className="mt-3 flex items-center">{proxyLostBadge}</div>
        ) : (
          // Proxy đã bị xoá: không hiện thông tin proxy cũ, giữ chiều cao card.
          <div aria-hidden="true" className="mt-3 h-5" />
        )}

        <div className="mt-2 flex min-h-[34px] items-start gap-2 text-sm text-[var(--text-secondary)]">
          <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          {profile.notes !== '' ? (
            <p title={profile.notes} className="line-clamp-2 min-w-0 break-words">
              {profile.notes}
            </p>
          ) : (
            <p className="text-[var(--text-muted)]">{STRINGS.profile.noNotes}</p>
          )}
        </div>

        <div className="mt-4 flex items-center gap-2">
          {running ? (
            <Button
              variant="danger"
              leftIcon={<Square className="h-3.5 w-3.5" />}
              loading={closing}
              disabled={deleting}
              onClick={() => void close(profile)}
              className="flex-1"
            >
              {STRINGS.profile.close}
            </Button>
          ) : (
            <Button
              leftIcon={<Play className="h-3.5 w-3.5" />}
              disabled={browserMissing || deleting}
              title={
                browserMissing ? STRINGS.profile.browserNotInstalled : STRINGS.launch.shiftClickHint
              }
              onClick={(event) => {
                // Shift+click: mở ngay với tuỳ chọn mặc định, bỏ qua modal.
                if (event.shiftKey) {
                  void launch(profile, browserName, {
                    incognito: profile.incognitoDefault,
                    blockLocation: profile.blockLocationDefault
                  })
                } else {
                  openModal('launch', profile)
                }
              }}
              className="flex-1"
            >
              {STRINGS.profile.open}
            </Button>
          )}
          <IconButton
            label={STRINGS.profile.edit}
            disabled={deleting}
            onClick={() => openModal('profile-edit', profile)}
            className="h-9 w-9 border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <Settings className="h-4 w-4" />
          </IconButton>
          <IconButton
            label={STRINGS.profile.delete}
            disabled={deleting}
            variant="danger"
            onClick={() => onDelete(profile)}
            className="h-9 w-9 border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <Trash2 className="h-4 w-4" />
          </IconButton>
        </div>
      </div>
    </motion.div>
  )
}
