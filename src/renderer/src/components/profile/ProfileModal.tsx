import { useRef, useState } from 'react'
import { AlertTriangle, Ghost, MapPin } from 'lucide-react'
import {
  BROWSER_IDS,
  type BrowserInfo,
  type BrowserId,
  type CreateProfileInput,
  type Profile,
  type UpdateProfileInput
} from '@shared/types'
import { validateCreateProfileInput, validateUpdateProfileInput } from '@shared/validation'
import { errorMessage, toastError } from '../../lib/errors'
import { STRINGS } from '../../lib/strings'
import { isBrowserMissing, useBrowserStore } from '../../stores/useBrowserStore'
import { useProfileStore } from '../../stores/useProfileStore'
import { useProxyStore } from '../../stores/useProxyStore'
import { pushToast } from '../../stores/useToastStore'
import { useUIStore } from '../../stores/useUIStore'
import { BrowserIcon } from '../BrowserIcon'
import { Button } from '../ui/Button'
import { CheckCard } from '../ui/CheckCard'
import { Field } from '../ui/Field'
import { Input } from '../ui/Input'
import { Modal } from '../ui/Modal'
import { RadioCard } from '../ui/RadioCard'
import { Select } from '../ui/Select'
import { Textarea } from '../ui/Textarea'

type FieldErrors = Partial<Record<string, string>>

/** Lấy params.field từ lỗi VALIDATION_ERROR (cả AppError shared lẫn object qua preload). */
function validationField(err: unknown): string | null {
  if (typeof err !== 'object' || err === null) return null
  const record = err as { code?: unknown; params?: unknown }
  if (record.code !== 'VALIDATION_ERROR') return null
  if (typeof record.params !== 'object' || record.params === null) return 'input'
  const field = (record.params as { field?: unknown }).field
  return typeof field === 'string' ? field : 'input'
}

/** Trường có chỗ hiện lỗi trong form; lỗi ở trường khác phải toast, không được im lặng. */
const INLINE_ERROR_FIELDS = ['name', 'browserId', 'proxyId', 'notes']

function fieldErrorMessage(field: string, err: unknown): string {
  return STRINGS.profile.fieldErrors[field] ?? errorMessage(err)
}

interface ProfileFormProps {
  /** null = tạo mới. Form được mount lại theo key ở host nên state luôn sạch. */
  profile: Profile | null
  /** Đóng theo yêu cầu người dùng; host bỏ qua khi đang lưu. */
  onClose: () => void
  onSaved: () => void
  onSavingChange: (saving: boolean) => void
}

function ProfileForm({
  profile,
  onClose,
  onSaved,
  onSavingChange
}: ProfileFormProps): React.JSX.Element {
  const isEdit = profile !== null
  const browsers = useBrowserStore((state) => state.browsers)
  const proxies = useProxyStore((state) => state.proxies)
  const openProxyManager = useProxyStore((state) => state.openManager)
  const create = useProfileStore((state) => state.create)
  const update = useProfileStore((state) => state.update)

  const [name, setName] = useState(profile?.name ?? '')
  const [browserId, setBrowserId] = useState<BrowserId>(profile?.browserId ?? 'chrome')
  const [proxyId, setProxyId] = useState(profile?.proxyId ?? '')
  const [notes, setNotes] = useState(profile?.notes ?? '')
  const [incognitoDefault, setIncognitoDefault] = useState(profile?.incognitoDefault ?? false)
  const [blockLocationDefault, setBlockLocationDefault] = useState(
    profile?.blockLocationDefault ?? false
  )
  const [errors, setErrors] = useState<FieldErrors>({})
  const [saving, setSaving] = useState(false)
  // Ref chặn submit lần 2 ngay cả trước khi state saving kịp render lại nút.
  const savingRef = useRef(false)

  const browserInfo = (id: BrowserId): BrowserInfo | undefined =>
    browsers.find((browser) => browser.id === id)
  const selectedBrowser = browserInfo(browserId)
  const selectedMissing = selectedBrowser !== undefined && isBrowserMissing(selectedBrowser)
  const proxyMissing = proxyId !== '' && !proxies.some((proxy) => proxy.id === proxyId)

  const clearError = (field: string): void => {
    setErrors((current) => {
      if (current[field] === undefined) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  const showValidationError = (field: string, err: unknown): void => {
    if (INLINE_ERROR_FIELDS.includes(field)) setErrors({ [field]: fieldErrorMessage(field, err) })
    else toastError(err)
  }

  const handleSubmit = async (): Promise<void> => {
    if (savingRef.current) return
    const input: CreateProfileInput = {
      name: name.trim(),
      browserId,
      proxyId: proxyId === '' ? null : proxyId,
      notes,
      incognitoDefault,
      blockLocationDefault
    }
    const patch: UpdateProfileInput = {
      name: input.name,
      proxyId: input.proxyId,
      notes,
      incognitoDefault,
      blockLocationDefault
    }

    // Validate trước khi gửi bằng đúng hàm shared main dùng (REVIEW C8):
    // tên toàn dấu cách báo lỗi dưới ô Tên và không gọi API.
    try {
      if (isEdit) validateUpdateProfileInput(patch)
      else validateCreateProfileInput(input)
    } catch (err) {
      const field = validationField(err) ?? 'input'
      showValidationError(field, err)
      return
    }

    savingRef.current = true
    setSaving(true)
    onSavingChange(true)
    setErrors({})
    try {
      const saved = isEdit ? await update(profile.id, patch) : await create(input)
      pushToast({
        type: 'success',
        title: isEdit
          ? STRINGS.profile.updatedToast(saved.name)
          : STRINGS.profile.createdToast(saved.name)
      })
      onSaved()
    } catch (err) {
      // VALIDATION_ERROR từ main hiện dưới đúng field; lỗi khác store đã toast.
      const field = validationField(err)
      if (field !== null) showValidationError(field, err)
    } finally {
      savingRef.current = false
      setSaving(false)
      onSavingChange(false)
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void handleSubmit()
      }}
      className="space-y-4"
    >
      {/* Không dùng autoFocus: Modal tự focus ô đầu tiên. autoFocus chạy trước khi Modal
          ghi nhớ nút đã mở nó, nên lúc đóng focus không quay lại được nút đó. */}
      <Field label={STRINGS.profile.nameLabel} required>
        <Input
          value={name}
          maxLength={80}
          placeholder={STRINGS.profile.namePlaceholder}
          error={errors.name}
          onChange={(event) => {
            setName(event.target.value)
            clearError('name')
          }}
          onKeyDown={(event) => {
            // Enter submit; đang ghép chữ bằng bộ gõ (isComposing) thì bỏ qua.
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault()
              void handleSubmit()
            }
          }}
        />
      </Field>

      <Field label={STRINGS.profile.browserLabel} required>
        <div
          role="radiogroup"
          aria-label={STRINGS.profile.browserLabel}
          title={isEdit ? STRINGS.profile.browserLocked : undefined}
          className="grid grid-cols-3 gap-2"
        >
          {BROWSER_IDS.map((id) => {
            const info = browserInfo(id)
            const missing = info !== undefined && isBrowserMissing(info)
            return (
              <RadioCard<BrowserId>
                key={id}
                value={id}
                selected={browserId === id}
                warning={missing}
                disabled={isEdit}
                onChange={(value) => {
                  setBrowserId(value)
                  clearError('browserId')
                }}
              >
                <BrowserIcon id={id} size={26} />
                <span className="text-sm font-medium">
                  {info?.displayName ?? STRINGS.browserNames[id]}
                </span>
              </RadioCard>
            )
          })}
        </div>
        {errors.browserId !== undefined && (
          <p role="alert" className="mt-1 text-sm text-[var(--danger)]">
            {errors.browserId}
          </p>
        )}
        {selectedMissing && (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-[var(--warning)]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            {STRINGS.profile.browserNotInstalledOnMachine(
              selectedBrowser?.displayName ?? STRINGS.browserNames[browserId]
            )}
          </p>
        )}
      </Field>

      <Field label={STRINGS.profile.proxyLabel}>
        <Select
          value={proxyId}
          error={errors.proxyId}
          onChange={(event) => {
            setProxyId(event.target.value)
            clearError('proxyId')
          }}
        >
          <option value="">{STRINGS.profile.noProxy}</option>
          {proxyMissing && <option value={proxyId}>{STRINGS.profile.proxyMissing}</option>}
          {proxies.map((proxy) => (
            <option key={proxy.id} value={proxy.id}>
              {STRINGS.proxy.optionLabel(proxy.name, proxy.host, proxy.port, proxy.type)}
            </option>
          ))}
        </Select>
        <Button
          variant="link"
          className="mt-1 px-0"
          onClick={() =>
            // ProxyManager chồng lên modal này; lưu xong proxy mới được chọn
            // sẵn, dữ liệu đang nhập ở đây giữ nguyên (S13).
            openProxyManager({
              createNew: true,
              onCreated: (proxy) => {
                setProxyId(proxy.id)
                clearError('proxyId')
              }
            })
          }
        >
          {STRINGS.profile.addProxy}
        </Button>
      </Field>

      <Field label={STRINGS.profile.notesLabel}>
        <Textarea
          value={notes}
          rows={4}
          maxLength={500}
          placeholder={STRINGS.profile.notesPlaceholder}
          error={errors.notes}
          onChange={(event) => {
            setNotes(event.target.value)
            clearError('notes')
          }}
        />
      </Field>

      <Field label={STRINGS.profile.optionsLabel}>
        <div className="space-y-2">
          <CheckCard
            checked={incognitoDefault}
            onChange={setIncognitoDefault}
            icon={<Ghost className="h-4 w-4" />}
            title={STRINGS.profile.incognitoTitle}
            desc={STRINGS.profile.incognitoDesc}
          />
          <CheckCard
            checked={blockLocationDefault}
            onChange={setBlockLocationDefault}
            icon={<MapPin className="h-4 w-4" />}
            title={STRINGS.profile.blockLocationTitle}
            desc={STRINGS.profile.blockLocationDesc}
          />
        </div>
      </Field>

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          {STRINGS.confirm.cancel}
        </Button>
        <Button type="submit" loading={saving}>
          {isEdit ? STRINGS.profile.saveSubmit : STRINGS.profile.createSubmit}
        </Button>
      </div>
    </form>
  )
}

/**
 * Host modal tạo/sửa profile theo modal state của useUIStore.
 * Form key theo lần mở (openId): mở lại bất cứ lúc nào, kể cả khi hiệu ứng
 * đóng chưa xong, luôn là form sạch, không sót dữ liệu cũ.
 */
export function ProfileModal(): React.JSX.Element {
  const modal = useUIStore((state) => state.modal)
  const closeModal = useUIStore((state) => state.closeModal)
  // Đang lưu thì Esc / bấm nền / nút × không đóng: đóng giữa chừng sẽ nuốt mất lỗi,
  // và lúc lưu xong lại đóng nhầm modal khác vừa mở.
  const savingRef = useRef(false)
  const requestClose = (): void => {
    if (!savingRef.current) closeModal()
  }
  const open = modal.type === 'profile-create' || modal.type === 'profile-edit'
  const profile =
    modal.type === 'profile-edit' && typeof modal.payload === 'object' && modal.payload !== null
      ? (modal.payload as Profile)
      : null

  return (
    <Modal
      open={open}
      onClose={requestClose}
      width={560}
      title={profile !== null ? STRINGS.profile.editTitle : STRINGS.profile.createTitle}
      data-testid="profile-modal"
    >
      {open && (
        <ProfileForm
          key={modal.openId}
          profile={profile}
          onClose={requestClose}
          onSaved={closeModal}
          onSavingChange={(saving) => {
            savingRef.current = saving
          }}
        />
      )}
    </Modal>
  )
}
