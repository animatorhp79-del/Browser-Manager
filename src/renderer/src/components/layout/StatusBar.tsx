import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { cn } from '../../lib/cn'
import { STRINGS } from '../../lib/strings'
import { isBrowserMissing, useBrowserStore } from '../../stores/useBrowserStore'
import { useProfileStore } from '../../stores/useProfileStore'
import { useUIStore } from '../../stores/useUIStore'
import { FOCUS_RING } from '../ui/focusRing'

/** Status bar 28px (UI_SPEC 4.5, REVIEW B8). Số profile đang mở từ registry S14. */
export function StatusBar(): React.JSX.Element {
  const browsers = useBrowserStore((state) => state.browsers)
  const setStatusFilter = useUIStore((state) => state.setStatusFilter)
  const statuses = useProfileStore((state) => state.statuses)
  const runningCount = Object.values(statuses).filter((status) => status.running).length
  const [version, setVersion] = useState('')

  useEffect(() => {
    let cancelled = false
    window.api.app
      .getVersion()
      .then((value) => {
        if (!cancelled) setVersion(value)
      })
      .catch((err: unknown) => {
        console.error('[app] Không lấy được phiên bản ứng dụng:', err)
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
          onClick={() => setStatusFilter('running')}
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
            <span className="flex min-w-0 items-center gap-1.5 truncate text-[var(--warning)]">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span className="truncate" title={missingText}>
                {missingText}
              </span>
            </span>
          </>
        )}
      </div>
      {version !== '' && <span className="shrink-0 font-mono">v{version}</span>}
    </div>
  )
}
