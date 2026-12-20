import { useRef, useState } from 'react'
import { Lock, Mail, MapPin } from 'lucide-react'
import { nativeProfileKey } from '@shared/native-profiles'
import type { NativeProfile } from '@shared/types'
import { cn } from '../../lib/cn'
import { maskEmail } from '../../lib/email'
import { STRINGS } from '../../lib/strings'
import { useAccountStore } from '../../stores/useAccountStore'
import { useBrowserStore } from '../../stores/useBrowserStore'
import { useNativeProfileStore } from '../../stores/useNativeProfileStore'
import { pushToast } from '../../stores/useToastStore'
import { useUIStore } from '../../stores/useUIStore'
import { BrowserIcon } from '../BrowserIcon'
import { AlertBanner } from '../ui/AlertBanner'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { InfoRow } from '../ui/InfoRow'
import { Input } from '../ui/Input'
import { Modal } from '../ui/Modal'
import { Textarea } from '../ui/Textarea'

interface NativeDetailFormProps {
  profile: NativeProfile
  onClose: () => void
  onSavingChange: (saving: boolean) => void
}

/**
 * Chi tiết profile gốc (S21, REVIEW D16): sửa được ghi chú; tên chỉ xem
 * (đổi tên trong trình duyệt); Proxy và Chặn vị trí ở dạng khoá kèm giải
 * thích — không nêu tên một tiện ích cụ thể nào.
 */
function NativeDetailForm({
  profile,
  onClose,
  onSavingChange
}: NativeDetailFormProps): React.JSX.Element {
  const browsers = useBrowserStore((state) => state.browsers)
  const updateNotes = useNativeProfileStore((state) => state.updateNotes)
  const hideEmails = useUIStore((state) => state.hideEmails)
  const emails = useAccountStore(
    (state) => state.accounts.native[nativeProfileKey(profile.browserId, profile.dirName)]
  )
  const [notes, setNotes] = useState(profile.notes)
  const [notesError, setNotesError] = useState<string | undefined>(undefined)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)

  const browser = browsers.find((item) => item.id === profile.browserId)
  const browserName = browser?.displayName ?? STRINGS.browserNames[profile.browserId]

  const handleSave = async (): Promise<void> => {
    if (savingRef.current) return
    if (notes.length > 500) {
      setNotesError(STRINGS.native.notesTooLong)
      return
    }
    savingRef.current = true
    setSaving(true)
    onSavingChange(true)
    try {
      await updateNotes(profile, notes)
      pushToast({ type: 'success', title: STRINGS.native.notesSavedToast(profile.name) })
      onClose()
    } catch (err) {
      // Lỗi validation hiện dưới ô ghi chú; lỗi khác store đã toast.
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? (err as { code?: unknown }).code
          : null
      if (code === 'VALIDATION_ERROR') setNotesError(STRINGS.native.notesTooLong)
    } finally {
      savingRef.current = false
      setSaving(false)
      onSavingChange(false)
    }
  }

  return (
    <form
      data-testid="native-profile-modal"
      onSubmit={(event) => {
        event.preventDefault()
        void handleSave()
      }}
    >
      <div className="space-y-4">
        <Field label={STRINGS.native.nameLabel} hint={STRINGS.native.renameHint}>
          <Input value={profile.name} readOnly disabled aria-readonly="true" />
        </Field>

        <div className="space-y-3 rounded-xl bg-[var(--bg-surface)] p-3">
          <InfoRow
            icon={<BrowserIcon id={profile.browserId} size={18} />}
            label={STRINGS.native.browserLabel}
            value={browserName}
          />
          {profile.browserId === 'chrome' && (
            <InfoRow
              icon={<Mail className="h-4 w-4" />}
              label={STRINGS.account.label}
              value={
                emails && emails.length > 0 ? (
                  <span className="flex flex-col">
                    {emails.map((email) => (
                      <span key={email} className={cn('truncate', !hideEmails && 'select-text')}>
                        {hideEmails ? maskEmail(email) : email}
                      </span>
                    ))}
                  </span>
                ) : emails === null ? (
                  STRINGS.account.unreadable
                ) : (
                  STRINGS.account.none
                )
              }
            />
          )}
          <InfoRow
            icon={<Lock className="h-4 w-4" />}
            label={STRINGS.native.proxyLabel}
            value={STRINGS.native.proxyLockedValue}
          />
          <InfoRow
            icon={<MapPin className="h-4 w-4" />}
            label={STRINGS.native.blockLocationLabel}
            value={STRINGS.native.blockLocationLockedValue}
          />
        </div>

        <AlertBanner
          variant="info"
          title={STRINGS.native.lockedTitle}
          description={
            <ul className="list-disc space-y-1 pl-4">
              {STRINGS.native.lockedPoints.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          }
        />

        <Field label={STRINGS.native.notesLabel}>
          <Textarea
            value={notes}
            maxLength={500}
            rows={3}
            placeholder={STRINGS.native.notesPlaceholder}
            error={notesError}
            disabled={saving}
            onChange={(event) => {
              setNotes(event.target.value)
              setNotesError(undefined)
            }}
          />
        </Field>
      </div>

      <div className="mt-6 flex justify-end gap-2">
        <Button type="button" variant="ghost" disabled={saving} onClick={onClose}>
          {STRINGS.native.cancel}
        </Button>
        <Button type="submit" loading={saving}>
          {STRINGS.native.saveNotes}
        </Button>
      </div>
    </form>
  )
}

/** Host modal chi tiết profile gốc: payload là NativeProfile, lấy bản mới nhất từ store. */
export function NativeProfileModal(): React.JSX.Element {
  const modal = useUIStore((state) => state.modal)
  const closeModal = useUIStore((state) => state.closeModal)
  const profiles = useNativeProfileStore((state) => state.profiles)
  const [saving, setSaving] = useState(false)

  const payload =
    modal.type === 'native-detail' && typeof modal.payload === 'object' && modal.payload !== null
      ? (modal.payload as NativeProfile)
      : null
  const profile =
    payload !== null
      ? (profiles.find(
          (item) => item.browserId === payload.browserId && item.dirName === payload.dirName
        ) ?? payload)
      : null

  const handleClose = (): void => {
    if (!saving) closeModal()
  }

  return (
    <Modal
      open={profile !== null}
      onClose={handleClose}
      width={560}
      title={profile !== null ? STRINGS.native.detailTitle(profile.name) : ''}
    >
      {profile !== null && (
        <NativeDetailForm
          key={`${profile.browserId}:${profile.dirName}-${modal.openId}`}
          profile={profile}
          onClose={closeModal}
          onSavingChange={setSaving}
        />
      )}
    </Modal>
  )
}
