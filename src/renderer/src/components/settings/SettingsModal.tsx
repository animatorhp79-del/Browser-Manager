import { useEffect, useRef, useState } from 'react'
import { FolderOpen, Moon, RefreshCw, Sun } from 'lucide-react'
import { BROWSER_IDS, type AppInfo, type DataSize, type Theme } from '@shared/types'
import { toastError } from '../../lib/errors'
import { STRINGS } from '../../lib/strings'
import { isBrowserMissing, useBrowserStore } from '../../stores/useBrowserStore'
import { pushToast } from '../../stores/useToastStore'
import { useUIStore } from '../../stores/useUIStore'
import { BrowserIcon } from '../BrowserIcon'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { SectionLabel } from '../ui/SectionLabel'
import { SegmentedControl } from '../ui/SegmentedControl'

export type SettingsSection = 'appearance' | 'browsers' | 'data' | 'about'

/** Payload khi mở Settings từ StatusBar: { section: 'browsers' } để cuộn tới mục đó. */
function sectionFromPayload(payload: unknown): SettingsSection | null {
  if (typeof payload !== 'object' || payload === null) return null
  const section = (payload as { section?: unknown }).section
  return section === 'browsers' ||
    section === 'data' ||
    section === 'about' ||
    section === 'appearance'
    ? section
    : null
}

/** Dung lượng đọc được: 0 B, 12,4 MB… (số theo vi-VN). */
function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  const text = new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits: unit === 0 ? 0 : 1
  }).format(value)
  return `${text} ${units[unit]}`
}

interface SettingsBodyProps {
  initialSection: SettingsSection | null
}

/**
 * Nội dung Settings (S17). Host mount lại theo modal.openId nên mỗi lần mở
 * đều tính lại dung lượng + đọc lại thông tin app; đóng modal giữa chừng
 * chỉ bỏ qua kết quả (cancelled), không lỗi.
 */
function SettingsBody({ initialSection }: SettingsBodyProps): React.JSX.Element {
  const s = STRINGS.settings
  const theme = useUIStore((state) => state.theme)
  const setTheme = useUIStore((state) => state.setTheme)
  const browsers = useBrowserStore((state) => state.browsers)
  const redetect = useBrowserStore((state) => state.redetect)
  const [checking, setChecking] = useState(false)
  // Thư mục đang mở ('data' | 'log'): chặn bấm đúp mở 2 cửa sổ Explorer (S18).
  const [openingFolder, setOpeningFolder] = useState<'data' | 'log' | null>(null)
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null)
  const [appInfoFailed, setAppInfoFailed] = useState(false)
  const [dataSize, setDataSize] = useState<DataSize | 'error' | null>(null)
  const browsersSectionRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    window.api.app
      .getAppInfo()
      .then((info) => {
        if (!cancelled) setAppInfo(info)
      })
      .catch((err: unknown) => {
        console.error('[settings] Không lấy được thông tin ứng dụng:', err)
        if (!cancelled) setAppInfoFailed(true)
      })
    window.api.app
      .getDataSize()
      .then((size) => {
        if (!cancelled) setDataSize(size)
      })
      .catch((err: unknown) => {
        console.error('[settings] Không tính được dung lượng dữ liệu:', err)
        if (!cancelled) setDataSize('error')
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Mở từ cảnh báo StatusBar → cuộn tới mục Trình duyệt.
  useEffect(() => {
    if (initialSection !== 'browsers') return
    const frame = requestAnimationFrame(() => {
      browsersSectionRef.current?.scrollIntoView({ block: 'start' })
    })
    return () => cancelAnimationFrame(frame)
  }, [initialSection])

  const handleRedetect = async (): Promise<void> => {
    if (checking) return
    setChecking(true)
    try {
      const list = await redetect()
      const installed = list.filter((browser) => browser.installed).length
      pushToast({ type: 'success', title: s.redetectDone(installed, list.length) })
    } catch (err) {
      toastError(err)
    } finally {
      setChecking(false)
    }
  }

  const openFolder = (which: 'data' | 'log', open: () => Promise<void>): void => {
    if (openingFolder !== null) return
    setOpeningFolder(which)
    open()
      .catch((err: unknown) => toastError(err))
      .finally(() => setOpeningFolder(null))
  }

  const ordered = BROWSER_IDS.map((id) => browsers.find((browser) => browser.id === id)).filter(
    (browser) => browser !== undefined
  )

  return (
    <div className="space-y-6">
      {/* Giao diện — đồng bộ với nút toggle theme ở sidebar (cùng useUIStore). */}
      <section data-settings-section="appearance">
        <SectionLabel className="px-0">{s.appearance}</SectionLabel>
        <div className="mt-2">
          <SegmentedControl<Theme>
            value={theme}
            aria-label={s.appearance}
            onChange={(value) => void setTheme(value)}
            options={[
              {
                value: 'dark',
                label: (
                  <span className="flex items-center gap-1.5">
                    <Moon className="h-3.5 w-3.5" /> {s.themeDark}
                  </span>
                )
              },
              {
                value: 'light',
                label: (
                  <span className="flex items-center gap-1.5">
                    <Sun className="h-3.5 w-3.5" /> {s.themeLight}
                  </span>
                )
              }
            ]}
          />
        </div>
      </section>

      {/* Trình duyệt */}
      <section data-settings-section="browsers" ref={browsersSectionRef}>
        <div className="flex items-center justify-between gap-3">
          <SectionLabel className="px-0">{s.browsers}</SectionLabel>
          <Button
            variant="ghost"
            size="sm"
            loading={checking}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void handleRedetect()}
          >
            {checking ? s.checking : s.recheck}
          </Button>
        </div>
        <ul className="mt-2 divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)]">
          {ordered.map((browser) => (
            <li key={browser.id} className="flex items-center gap-3 px-3 py-2.5">
              <BrowserIcon id={browser.id} size={24} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-[var(--text-primary)]">
                    {browser.displayName}
                  </span>
                  {browser.installed ? (
                    <Badge variant="success">{s.installed}</Badge>
                  ) : isBrowserMissing(browser) ? (
                    <Badge variant="danger">{s.notInstalled}</Badge>
                  ) : (
                    <Badge>{s.notChecked}</Badge>
                  )}
                  {browser.installed && browser.version !== null && (
                    <span className="select-text text-sm text-[var(--text-muted)]">
                      v{browser.version}
                    </span>
                  )}
                </div>
                <p
                  className="mt-0.5 truncate font-mono text-sm text-[var(--text-muted)] select-text"
                  title={browser.exePath ?? undefined}
                >
                  {browser.exePath ?? s.noExePath}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Dữ liệu */}
      <section data-settings-section="data">
        <SectionLabel className="px-0">{s.data}</SectionLabel>
        <div className="mt-2 space-y-2">
          <div className="flex items-center gap-3">
            <p
              className="min-w-0 flex-1 truncate font-mono text-sm text-[var(--text-secondary)] select-text"
              title={appInfo?.dataDir}
            >
              {appInfo?.dataDir ?? (appInfoFailed ? s.loadFailed : s.loading)}
            </p>
            <Button
              variant="ghost"
              size="sm"
              loading={openingFolder === 'data'}
              disabled={openingFolder !== null && openingFolder !== 'data'}
              leftIcon={<FolderOpen className="h-3.5 w-3.5" />}
              onClick={() => openFolder('data', () => window.api.app.openDataFolder())}
            >
              {s.openFolder}
            </Button>
          </div>
          <p className="text-base text-[var(--text-secondary)]">
            {s.profilesSize}:{' '}
            <span className="font-medium text-[var(--text-primary)]">
              {dataSize === null
                ? s.calculating
                : dataSize === 'error'
                  ? s.sizeFailed
                  : `${dataSize.approximate ? '≈ ' : ''}${formatBytes(dataSize.bytes)}`}
            </span>
            {dataSize !== null && dataSize !== 'error' && dataSize.approximate && (
              <span className="text-[var(--text-muted)]"> {s.approximateNote}</span>
            )}
          </p>
        </div>
      </section>

      {/* Về ứng dụng */}
      <section data-settings-section="about">
        <SectionLabel className="px-0">{s.about}</SectionLabel>
        <div className="mt-2 flex items-center gap-3">
          <p className="min-w-0 flex-1 text-base text-[var(--text-secondary)]">
            <span className="font-medium text-[var(--text-primary)]">
              {appInfo?.name ?? STRINGS.app.name}
            </span>
            {appInfo !== null && <span className="select-text font-mono"> v{appInfo.version}</span>}
          </p>
          <Button
            variant="ghost"
            size="sm"
            loading={openingFolder === 'log'}
            disabled={openingFolder !== null && openingFolder !== 'log'}
            leftIcon={<FolderOpen className="h-3.5 w-3.5" />}
            onClick={() => openFolder('log', () => window.api.app.openLogFolder())}
          >
            {s.openLogFolder}
          </Button>
        </div>
      </section>
    </div>
  )
}

/** Modal Cài đặt 520px (S17), mở từ sidebar hoặc cảnh báo ở StatusBar. */
export function SettingsModal(): React.JSX.Element {
  const modal = useUIStore((state) => state.modal)
  const closeModal = useUIStore((state) => state.closeModal)
  const open = modal.type === 'settings'

  return (
    <Modal
      open={open}
      onClose={closeModal}
      width={520}
      title={STRINGS.settings.title}
      data-testid="settings-modal"
    >
      {open && (
        <SettingsBody key={modal.openId} initialSection={sectionFromPayload(modal.payload)} />
      )}
    </Modal>
  )
}
