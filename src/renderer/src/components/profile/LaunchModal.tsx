import { useRef, useState } from 'react'
import { Ghost, Globe, MapPin, Play } from 'lucide-react'
import type { Profile } from '@shared/types'
import { STRINGS } from '../../lib/strings'
import { isBrowserMissing, useBrowserStore } from '../../stores/useBrowserStore'
import { useProfileStore } from '../../stores/useProfileStore'
import { useProxyStore } from '../../stores/useProxyStore'
import { useUIStore } from '../../stores/useUIStore'
import { BrowserIcon } from '../BrowserIcon'
import { AlertBanner } from '../ui/AlertBanner'
import { Button } from '../ui/Button'
import { CheckCard } from '../ui/CheckCard'
import { InfoRow } from '../ui/InfoRow'
import { Modal } from '../ui/Modal'
import { ProxyBadge } from '../ui/ProxyBadge'

interface LaunchFormProps {
  profile: Profile
  onClose: () => void
  onLaunchingChange: (launching: boolean) => void
}

/** Form mở profile (UI_SPEC/mockup, width 440): tuỳ chọn mặc định lấy từ profile. */
function LaunchForm({ profile, onClose, onLaunchingChange }: LaunchFormProps): React.JSX.Element {
  const browsers = useBrowserStore((state) => state.browsers)
  const proxies = useProxyStore((state) => state.proxies)
  const launch = useProfileStore((state) => state.launch)

  const [incognito, setIncognito] = useState(profile.incognitoDefault)
  const [blockLocation, setBlockLocation] = useState(profile.blockLocationDefault)
  const [launching, setLaunching] = useState(false)
  // Ref chặn bấm Mở ngay lần 2 trước khi state kịp render lại nút.
  const launchingRef = useRef(false)

  const browser = browsers.find((item) => item.id === profile.browserId)
  const browserName = browser?.displayName ?? STRINGS.browserNames[profile.browserId]
  const browserMissing = browser !== undefined && isBrowserMissing(browser)
  const proxy =
    profile.proxyId !== null ? proxies.find((item) => item.id === profile.proxyId) : undefined
  const proxyMissing = profile.proxyId !== null && proxy === undefined

  const handleLaunch = async (): Promise<void> => {
    if (launchingRef.current || browserMissing) return
    launchingRef.current = true
    setLaunching(true)
    onLaunchingChange(true)
    try {
      const ok = await launch(profile, browserName, { incognito, blockLocation })
      // Thành công mới đóng; lỗi đã toastError trong store, giữ modal để sửa/thử lại.
      if (ok) onClose()
    } finally {
      launchingRef.current = false
      setLaunching(false)
      onLaunchingChange(false)
    }
  }

  return (
    <div data-testid="launch-modal">
      <div className="space-y-3 rounded-xl bg-[var(--bg-surface)] p-3">
        <InfoRow
          icon={<BrowserIcon id={profile.browserId} size={18} />}
          label={STRINGS.launch.browserLabel}
          value={browserName}
        />
        <InfoRow
          icon={<Globe className="h-4 w-4" />}
          label={STRINGS.launch.proxyLabel}
          value={
            proxy !== undefined ? (
              <span className="flex min-w-0 items-center gap-2">
                <span className="min-w-0 truncate font-mono select-text">
                  {proxy.host}:{proxy.port}
                </span>
                <ProxyBadge type={proxy.type} className="shrink-0" />
              </span>
            ) : proxyMissing ? (
              STRINGS.launch.proxyMissing
            ) : (
              STRINGS.launch.noProxy
            )
          }
        />
      </div>

      {browserMissing && (
        <AlertBanner
          variant="danger"
          title={STRINGS.launch.browserNotInstalled(browserName)}
          className="mt-4"
        />
      )}

      <div className="mt-4 space-y-2">
        <CheckCard
          checked={incognito}
          onChange={setIncognito}
          icon={<Ghost className="h-4 w-4" />}
          title={STRINGS.launch.incognitoTitle}
          desc={STRINGS.launch.incognitoDesc}
          disabled={launching}
        />
        <CheckCard
          checked={blockLocation}
          onChange={setBlockLocation}
          icon={<MapPin className="h-4 w-4" />}
          title={STRINGS.launch.blockLocationTitle}
          desc={STRINGS.launch.blockLocationDesc}
          disabled={launching}
        />
      </div>

      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" disabled={launching} onClick={onClose}>
          {STRINGS.launch.cancel}
        </Button>
        <Button
          variant="app"
          leftIcon={<Play className="h-3.5 w-3.5" />}
          // Enter là mở luôn; không đánh dấu thì focus rơi vào ô Ẩn danh, Enter bật nhầm nó.
          data-autofocus="true"
          loading={launching}
          disabled={browserMissing}
          title={browserMissing ? STRINGS.profile.browserNotInstalled : undefined}
          onClick={() => void handleLaunch()}
        >
          {STRINGS.launch.openNow}
        </Button>
      </div>
    </div>
  )
}

/** Host modal mở profile: payload là Profile từ card; lấy bản mới nhất từ store. */
export function LaunchModal(): React.JSX.Element {
  const modal = useUIStore((state) => state.modal)
  const closeModal = useUIStore((state) => state.closeModal)
  const profiles = useProfileStore((state) => state.profiles)
  const [launching, setLaunching] = useState(false)

  const payload =
    modal.type === 'launch' && typeof modal.payload === 'object' && modal.payload !== null
      ? (modal.payload as Profile)
      : null
  const profile =
    payload !== null ? (profiles.find((item) => item.id === payload.id) ?? payload) : null
  const open = profile !== null

  // Đang mở trình duyệt thì không đóng modal bằng Esc/backdrop/nút ×.
  const handleClose = (): void => {
    if (!launching) closeModal()
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      width={440}
      title={profile !== null ? STRINGS.launch.title(profile.name) : ''}
    >
      {profile !== null && (
        <LaunchForm
          key={`${profile.id}-${modal.openId}`}
          profile={profile}
          onClose={closeModal}
          onLaunchingChange={setLaunching}
        />
      )}
    </Modal>
  )
}
