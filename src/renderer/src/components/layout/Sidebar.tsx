import type { ReactNode } from 'react'
import { AlertTriangle, Globe, Layers, Moon, Settings, Sun } from 'lucide-react'
import { BROWSER_IDS } from '@shared/types'
import { cn } from '../../lib/cn'
import { STRINGS } from '../../lib/strings'
import { isBrowserMissing, useBrowserStore } from '../../stores/useBrowserStore'
import { useNativeProfileStore } from '../../stores/useNativeProfileStore'
import { useProfileStore } from '../../stores/useProfileStore'
import { useProxyStore } from '../../stores/useProxyStore'
import { useUIStore } from '../../stores/useUIStore'
import { BrowserIcon } from '../BrowserIcon'
import { SectionLabel } from '../ui/SectionLabel'
import { Skeleton } from '../ui/Skeleton'
import { FOCUS_RING } from '../ui/focusRing'

interface SidebarItemProps {
  active: boolean
  onClick: () => void
  icon: ReactNode
  label: string
  count?: number
  /** Chưa tải xong lần đầu: hiện skeleton thay cho số đếm (S18). */
  countLoading?: boolean
  warning?: boolean
  title?: string
}

/** Mục sidebar theo UI_SPEC 5.13. */
function SidebarItem({
  active,
  onClick,
  icon,
  label,
  count,
  countLoading = false,
  warning = false,
  title
}: SidebarItemProps): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active || undefined}
      aria-busy={countLoading || undefined}
      title={warning ? STRINGS.sidebar.notInstalled : title}
      className={cn(
        'group flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-base transition-colors duration-150',
        FOCUS_RING,
        active
          ? 'bg-[var(--accent-soft)] text-[var(--accent-solid)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
      )}
    >
      <span className="shrink-0">{icon}</span>
      <span className="flex-1 truncate text-left font-medium">{label}</span>
      {warning && (
        <span title={STRINGS.sidebar.notInstalled} className="flex shrink-0">
          <AlertTriangle className="h-3.5 w-3.5 text-[var(--warning)]" />
        </span>
      )}
      {countLoading ? (
        <Skeleton className="h-4 w-6 shrink-0 rounded-sm" />
      ) : (
        count !== undefined && (
          <span
            className={cn(
              'rounded-sm px-1.5 py-0.5 text-[11px] font-medium',
              active
                ? 'bg-[color-mix(in_srgb,var(--accent-solid)_20%,transparent)]'
                : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
            )}
          >
            {count}
          </span>
        )
      )}
    </button>
  )
}

/** Sidebar 240px (UI_SPEC 4.3). Count profile thật theo browser (S10). */
export function Sidebar(): React.JSX.Element {
  const browsers = useBrowserStore((state) => state.browsers)
  const browsersLoading = useBrowserStore((state) => state.loading)
  const activeBrowser = useUIStore((state) => state.activeBrowser)
  const setActiveBrowser = useUIStore((state) => state.setActiveBrowser)
  const openModal = useUIStore((state) => state.openModal)
  const theme = useUIStore((state) => state.theme)
  const profiles = useProfileStore((state) => state.profiles)
  const nativeProfiles = useNativeProfileStore((state) => state.profiles)
  const nativeLoaded = useNativeProfileStore((state) => state.loaded)
  const profilesLoading = useProfileStore((state) => state.loading)
  const proxyCount = useProxyStore((state) => state.proxies.length)
  const proxiesLoading = useProxyStore((state) => state.loading)
  const openProxyManager = useProxyStore((state) => state.openManager)
  const toggleTheme = useUIStore((state) => state.toggleTheme)

  // Skeleton số đếm chỉ ở lần tải đầu (chưa có dữ liệu nào): nạp lại khi đã
  // có danh sách thì giữ số cũ, không nháy skeleton (S18).
  const profileCountLoading =
    (profilesLoading || !nativeLoaded) && profiles.length === 0 && nativeProfiles.length === 0
  const proxyCountLoading = proxiesLoading && proxyCount === 0
  const browserRowsLoading = browsersLoading && browsers.length === 0

  // Thứ tự cố định Chrome → Edge → Cốc Cốc, không phụ thuộc thứ tự DB trả về.
  const ordered = BROWSER_IDS.map((id) => browsers.find((browser) => browser.id === id)).filter(
    (browser) => browser !== undefined
  )

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
      <div className="flex-1 overflow-y-auto p-3">
        <SectionLabel>{STRINGS.sidebar.browsers}</SectionLabel>
        <div className="mt-2 space-y-0.5" aria-busy={browserRowsLoading || undefined}>
          <SidebarItem
            active={activeBrowser === null}
            onClick={() => setActiveBrowser(null)}
            icon={<Layers className="h-4 w-4" />}
            label={STRINGS.sidebar.all}
            count={profiles.length + nativeProfiles.length}
            countLoading={profileCountLoading}
          />
          {browserRowsLoading
            ? BROWSER_IDS.map((id) => (
                <div key={id} aria-hidden="true" className="flex items-center gap-2.5 px-2 py-2">
                  <Skeleton className="h-[18px] w-[18px] shrink-0 rounded-sm" />
                  <Skeleton className="h-4 flex-1" />
                  <Skeleton className="h-4 w-6 shrink-0 rounded-sm" />
                </div>
              ))
            : ordered.map((browser) => (
                <SidebarItem
                  key={browser.id}
                  active={activeBrowser === browser.id}
                  onClick={() => setActiveBrowser(browser.id)}
                  icon={<BrowserIcon id={browser.id} size={18} />}
                  label={browser.displayName}
                  count={
                    profiles.filter((profile) => profile.browserId === browser.id).length +
                    nativeProfiles.filter((profile) => profile.browserId === browser.id).length
                  }
                  countLoading={profileCountLoading}
                  warning={isBrowserMissing(browser)}
                />
              ))}
        </div>

        <div className="my-4 h-px bg-[var(--border-subtle)]" />

        <SectionLabel>{STRINGS.sidebar.proxy}</SectionLabel>
        <div className="mt-2">
          <SidebarItem
            active={false}
            onClick={() => openProxyManager()}
            icon={<Globe className="h-4 w-4" />}
            label={STRINGS.sidebar.manageProxy}
            count={proxyCount}
            countLoading={proxyCountLoading}
            title={STRINGS.shortcuts.manageProxy}
          />
        </div>
      </div>

      <div className="border-t border-[var(--border-subtle)] p-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => openModal('settings')}
            className={cn(
              'flex flex-1 items-center gap-2 rounded-md px-2 py-2 text-base text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
              FOCUS_RING
            )}
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span className="font-medium">{STRINGS.sidebar.settings}</span>
          </button>
          <button
            type="button"
            onClick={() => void toggleTheme()}
            title={STRINGS.sidebar.toggleTheme}
            aria-label={STRINGS.sidebar.toggleTheme}
            className={cn(
              'flex items-center gap-1 rounded-md bg-[var(--bg-surface)] px-1.5 py-1 text-[11px] font-medium text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
              FOCUS_RING
            )}
          >
            {theme === 'dark' ? (
              <>
                <Moon className="h-3 w-3" /> {STRINGS.sidebar.themeDark}
              </>
            ) : (
              <>
                <Sun className="h-3 w-3" /> {STRINGS.sidebar.themeLight}
              </>
            )}
          </button>
        </div>
      </div>
    </aside>
  )
}
