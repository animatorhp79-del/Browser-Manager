import { useEffect, useState } from 'react'
import { AlertTriangle, Bug } from 'lucide-react'
import { nativeProfileKey } from '@shared/native-profiles'
import { cn } from '../../lib/cn'
import { STRINGS } from '../../lib/strings'
import { isBrowserMissing, useBrowserStore } from '../../stores/useBrowserStore'
import { useNativeProfileStore } from '../../stores/useNativeProfileStore'
import { useProfileStore } from '../../stores/useProfileStore'
import { useUIStore } from '../../stores/useUIStore'
import { FOCUS_RING } from '../ui/focusRing'

/** Status bar 28px (UI_SPEC 4.5, REVIEW B8). Số profile đang mở từ registry S14. */
export function StatusBar(): React.JSX.Element {
  const browsers = useBrowserStore((state) => state.browsers)
  const setStatusFilter = useUIStore((state) => state.setStatusFilter)
  const setSourceFilter = useUIStore((state) => state.setSourceFilter)
  const openModal = useUIStore((state) => state.openModal)
  const statuses = useProfileStore((state) => state.statuses)
  const nativeRunning = useNativeProfileStore((state) => state.running)
  const nativeProfiles = useNativeProfileStore((state) => state.profiles)
  // Đếm cả profile gốc, khớp với lưới khi lọc "Đang mở".
  const runningCount =
    Object.values(statuses).filter((status) => status.running).length +
    nativeProfiles.filter((item) =>
      nativeRunning.has(nativeProfileKey(item.browserId, item.dirName))
    ).length
  const [version, setVersion] = useState('')
  const [isDev, setIsDev] = useState(false)

  useEffect(() => {
    let cancelled = false
    window.api.app
      .getAppInfo()
      .then((info) => {
        if (cancelled) return
        setVersion(info.version)
        setIsDev(info.isDev)
      })
      .catch((err: unknown) => {
        console.error('[app] Không lấy được thông tin ứng dụng:', err)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const missingText = browsers
    .filter(isBrowserMissing)
    .map((browser) => STRINGS.statusBar.notInstalled(browser.displayName))
    .join(' • ')

  return (
    <div className="flex h-7 shrink-0 items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-base)] px-4 text-xs font-semibold text-[var(--text-muted)]">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={() => {
            // Số này tính mọi nguồn → bỏ lọc nguồn để lưới khớp với số đếm.
            setSourceFilter('all')
            setStatusFilter('running')
          }}
          className={cn(
            'flex shrink-0 items-center gap-1.5 rounded-sm px-1 py-0.5 transition-colors duration-150 hover:text-[var(--text-primary)]',
            FOCUS_RING
          )}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
          {STRINGS.statusBar.runningCount(runningCount)}
        </button>
        {missingText !== '' && (
          <>
            <span className="text-[var(--border-strong)]">•</span>
            <button
              type="button"
              onClick={() => openModal('settings', { section: 'browsers' })}
              title={STRINGS.statusBar.openBrowserSettings}
              className={cn(
                'flex min-w-0 items-center gap-1.5 truncate rounded-sm px-1 py-0.5 text-[var(--warning)] transition-colors duration-150 hover:text-[var(--text-primary)]',
                FOCUS_RING
              )}
            >
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span className="truncate" title={missingText}>
                {missingText}
              </span>
            </button>
          </>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {version !== '' && <span className="select-text font-mono">v{version}</span>}
        {isDev && (
          <button
            type="button"
            onClick={() => void window.api.window.toggleDevTools()}
            title={STRINGS.statusBar.devTools}
            aria-label={STRINGS.statusBar.devTools}
            className={cn(
              'flex items-center rounded-sm px-1 py-0.5 transition-colors duration-150 hover:text-[var(--text-primary)]',
              FOCUS_RING
            )}
          >
            <Bug className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  )
}
