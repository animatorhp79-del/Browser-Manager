import { useRef, useState } from 'react'
import { Ghost, Lock, Play } from 'lucide-react'
import type { NativeProfile } from '@shared/types'
import { STRINGS } from '../../lib/strings'
import { isBrowserMissing, useBrowserStore } from '../../stores/useBrowserStore'
import { useNativeProfileStore } from '../../stores/useNativeProfileStore'
import { useUIStore } from '../../stores/useUIStore'
import { BrowserIcon } from '../BrowserIcon'
import { AlertBanner } from '../ui/AlertBanner'
import { Button } from '../ui/Button'
import { CheckCard } from '../ui/CheckCard'
import { InfoRow } from '../ui/InfoRow'
import { Modal } from '../ui/Modal'

interface NativeLaunchFormProps {
  profile: NativeProfile
  onClose: () => void
  onLaunchingChange: (launching: boolean) => void
}

/**
 * Form mở profile gốc (S21): chỉ chọn Ẩn danh — không chặn vị trí, không
 * proxy (app không gán được cho profile gốc, REVIEW D16).
 */
function NativeLaunchForm({
  profile,
  onClose,
  onLaunchingChange
}: NativeLaunchFormProps): React.JSX.Element {
  const browsers = useBrowserStore((state) => state.browsers)
  const launch = useNativeProfileStore((state) => state.launch)
  const [incognito, setIncognito] = useState(false)
  const [launching, setLaunching] = useState(false)
  const launchingRef = useRef(false)

  const browser = browsers.find((item) => item.id === profile.browserId)
  const browserName = browser?.displayName ?? STRINGS.browserNames[profile.browserId]
  const browserMissing = browser !== undefined && isBrowserMissing(browser)

  const handleLaunch = async (): Promise<void> => {
    if (launchingRef.current || browserMissing) return
    launchingRef.current = true
    setLaunching(true)
    onLaunchingChange(true)
    try {
      const ok = await launch(profile, browserName, incognito)
      if (ok) onClose()
    } finally {
      launchingRef.current = false
      setLaunching(false)
      onLaunchingChange(false)
    }
  }

  return (
    <div data-testid="native-launch-modal">
      <div className="space-y-3 rounded-xl bg-[var(--bg-surface)] p-3">
        <InfoRow
          icon={<BrowserIcon id={profile.browserId} size={18} />}
          label={STRINGS.native.browserLabel}
          value={browserName}
        />
        <InfoRow
          icon={<Lock className="h-4 w-4" />}
          label={STRINGS.native.proxyLabel}
          value={STRINGS.native.proxyLockedValue}
        />
      </div>

      {browserMissing && (
        <AlertBanner
          variant="danger"
          title={STRINGS.launch.browserNotInstalled(browserName)}
          className="mt-4"
        />
      )}

      <div className="mt-4">
        <CheckCard
          checked={incognito}
          onChange={setIncognito}
          icon={<Ghost className="h-4 w-4" />}
          title={STRINGS.native.incognitoTitle}
          desc={STRINGS.native.incognitoDesc}
          disabled={launching}
        />
      </div>

      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" disabled={launching} onClick={onClose}>
          {STRINGS.native.cancel}
        </Button>
        <Button
          variant="native"
          leftIcon={<Play className="h-3.5 w-3.5" />}
          data-autofocus="true"
          loading={launching}
          disabled={browserMissing}
          title={browserMissing ? STRINGS.profile.browserNotInstalled : undefined}
          onClick={() => void handleLaunch()}
        >
          {STRINGS.native.openNow}
        </Button>
      </div>
    </div>
  )
}

/** Host modal mở profile gốc: payload là NativeProfile, lấy bản mới nhất từ store. */
export function NativeLaunchModal(): React.JSX.Element {
  const modal = useUIStore((state) => state.modal)
  const closeModal = useUIStore((state) => state.closeModal)
  const profiles = useNativeProfileStore((state) => state.profiles)
  const [launching, setLaunching] = useState(false)

  const payload =
    modal.type === 'native-launch' && typeof modal.payload === 'object' && modal.payload !== null
      ? (modal.payload as NativeProfile)
      : null
  const profile =
    payload !== null
      ? (profiles.find(
          (item) => item.browserId === payload.browserId && item.dirName === payload.dirName
        ) ?? payload)
      : null

  const handleClose = (): void => {
    if (!launching) closeModal()
  }

  return (
    <Modal
      open={profile !== null}
      onClose={handleClose}
      width={440}
      title={profile !== null ? STRINGS.native.launchTitle(profile.name) : ''}
    >
      {profile !== null && (
        <NativeLaunchForm
          key={`${profile.browserId}:${profile.dirName}-${modal.openId}`}
          profile={profile}
          onClose={closeModal}
          onLaunchingChange={setLaunching}
        />
      )}
    </Modal>
  )
}
