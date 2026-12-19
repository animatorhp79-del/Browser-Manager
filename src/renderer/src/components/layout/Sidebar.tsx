import { useEffect, useState, type ReactNode } from 'react'
import { AlertTriangle, Globe, Layers, Moon, Settings, Sun } from 'lucide-react'
import { BROWSER_IDS } from '@shared/types'
import { cn } from '../../lib/cn'
import { errorMessage } from '../../lib/errors'
import { STRINGS } from '../../lib/strings'
import { isBrowserMissing, useBrowserStore } from '../../stores/useBrowserStore'
import { confirm } from '../../stores/useConfirmStore'
import { pushToast, useToastStore } from '../../stores/useToastStore'
import { useProfileStore } from '../../stores/useProfileStore'
import { useProxyStore } from '../../stores/useProxyStore'
import { useUIStore } from '../../stores/useUIStore'
import { BrowserIcon } from '../BrowserIcon'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { SectionLabel } from '../ui/SectionLabel'
import { FOCUS_RING } from '../ui/focusRing'

// TODO(S18): xoá hook + nút test tạm S08 này (chỉ có ở bản dev).
declare global {
  interface Window {
    __bmDev?: {
      errorMessage: typeof errorMessage
      pushToast: typeof pushToast
      confirm: typeof confirm
      toastTitles: () => string[]
      dismissAllToasts: () => void
    }
  }
}

interface SidebarItemProps {
  active: boolean
  onClick: () => void
  icon: ReactNode
  label: string
  count?: number
  warning?: boolean
}

/** Mục sidebar theo UI_SPEC 5.13. */
function SidebarItem({
  active,
  onClick,
  icon,
  label,
  count,
  warning = false
}: SidebarItemProps): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active || undefined}
      title={warning ? STRINGS.sidebar.notInstalled : undefined}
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
      {count !== undefined && (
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
      )}
    </button>
  )
}

/**
 * Nút test tạm S08: bắn 4 loại toast + confirm + modal chồng.
 * Chỉ hiện khi import.meta.env.DEV. TODO(S18): xoá toàn bộ mục này.
 */
function DevTestSection(): React.JSX.Element {
  const [modalOpen, setModalOpen] = useState(false)
  const s = STRINGS.devTest

  useEffect(() => {
    window.__bmDev = {
      errorMessage,
      pushToast,
      confirm,
      toastTitles: () => useToastStore.getState().toasts.map((toast) => toast.title),
      dismissAllToasts: () => {
        for (const toast of useToastStore.getState().toasts) {
          useToastStore.getState().dismiss(toast.id)
        }
      }
    }
    return () => {
      delete window.__bmDev
    }
  }, [])

  const fireConfirm = async (): Promise<void> => {
    const ok = await confirm({
      title: s.confirmTitle,
      message: s.confirmMessage,
      confirmText: s.confirmText,
      danger: true
    })
    pushToast({ type: 'info', title: s.confirmResult(ok) })
  }

  const devButton =
    'rounded-md bg-[var(--bg-surface)] px-2 py-1 text-left text-sm text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'

  return (
    <div className="mb-3 border-b border-[var(--border-subtle)] pb-3">
      <SectionLabel>{s.section}</SectionLabel>
      <div className="mt-2 grid grid-cols-2 gap-1">
        <button
          type="button"
          className={cn(devButton, FOCUS_RING)}
          onClick={() =>
            pushToast({ type: 'success', title: s.toastSuccessTitle, message: s.toastMessage })
          }
        >
          {s.toastSuccess}
        </button>
        <button
          type="button"
          className={cn(devButton, FOCUS_RING)}
          onClick={() =>
            pushToast({ type: 'info', title: s.toastInfoTitle, message: s.toastMessage })
          }
        >
          {s.toastInfo}
        </button>
        <button
          type="button"
          className={cn(devButton, FOCUS_RING)}
          onClick={() =>
            pushToast({ type: 'warning', title: s.toastWarningTitle, message: s.toastMessage })
          }
        >
          {s.toastWarning}
        </button>
        <button
          type="button"
          className={cn(devButton, FOCUS_RING)}
          onClick={() =>
            pushToast({ type: 'error', title: s.toastErrorTitle, message: s.toastMessage })
          }
        >
          {s.toastError}
        </button>
        <button
          type="button"
          className={cn(devButton, FOCUS_RING)}
          onClick={() => void fireConfirm()}
        >
          {s.confirmDanger}
        </button>
        <button
          type="button"
          className={cn(devButton, FOCUS_RING)}
          onClick={() => setModalOpen(true)}
        >
          {s.openModal}
        </button>
      </div>
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        width={420}
        title={s.modalTitle}
        data-testid="dev-test-modal"
        footer={
          <Button variant="ghost" onClick={() => setModalOpen(false)}>
            {STRINGS.confirm.cancel}
          </Button>
        }
      >
        <p className="text-base text-[var(--text-secondary)]">{s.modalMessage}</p>
        <Button className="mt-4" onClick={() => void fireConfirm()}>
          {s.openConfirmOverModal}
        </Button>
      </Modal>
    </div>
  )
}

/** Sidebar 240px (UI_SPEC 4.3). Count profile thật theo browser (S10). */
export function Sidebar(): React.JSX.Element {
  const browsers = useBrowserStore((state) => state.browsers)
  const activeBrowser = useUIStore((state) => state.activeBrowser)
  const setActiveBrowser = useUIStore((state) => state.setActiveBrowser)
  const openModal = useUIStore((state) => state.openModal)
  const theme = useUIStore((state) => state.theme)
  const profiles = useProfileStore((state) => state.profiles)
  const proxyCount = useProxyStore((state) => state.proxies.length)
  const openProxyManager = useProxyStore((state) => state.openManager)
  const toggleTheme = useUIStore((state) => state.toggleTheme)

  // Thứ tự cố định Chrome → Edge → Cốc Cốc, không phụ thuộc thứ tự DB trả về.
  const ordered = BROWSER_IDS.map((id) => browsers.find((browser) => browser.id === id)).filter(
    (browser) => browser !== undefined
  )

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
      <div className="flex-1 overflow-y-auto p-3">
        <SectionLabel>{STRINGS.sidebar.browsers}</SectionLabel>
        <div className="mt-2 space-y-0.5">
          <SidebarItem
            active={activeBrowser === null}
            onClick={() => setActiveBrowser(null)}
            icon={<Layers className="h-4 w-4" />}
            label={STRINGS.sidebar.all}
            count={profiles.length}
          />
          {ordered.map((browser) => (
            <SidebarItem
              key={browser.id}
              active={activeBrowser === browser.id}
              onClick={() => setActiveBrowser(browser.id)}
              icon={<BrowserIcon id={browser.id} size={18} />}
              label={browser.displayName}
              count={profiles.filter((profile) => profile.browserId === browser.id).length}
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
          />
        </div>
      </div>

      <div className="border-t border-[var(--border-subtle)] p-3">
        {import.meta.env.DEV && <DevTestSection />}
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
