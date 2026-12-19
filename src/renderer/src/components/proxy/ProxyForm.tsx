import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Eye, EyeOff, RotateCw, Trash2 } from 'lucide-react'
import { parseProxyString, type ParsedProxyString } from '@shared/proxy-string'
import {
  PROXY_TYPES,
  type Proxy,
  type ProxyInput,
  type ProxyTestResult,
  type ProxyType
} from '@shared/types'
import { validateProxyInput } from '@shared/validation'
import { cn } from '../../lib/cn'
import { errorMessage, toastError } from '../../lib/errors'
import { STRINGS } from '../../lib/strings'
import { confirm } from '../../stores/useConfirmStore'
import { useProfileStore } from '../../stores/useProfileStore'
import { useProxyStore } from '../../stores/useProxyStore'
import { pushToast } from '../../stores/useToastStore'
import { AlertBanner } from '../ui/AlertBanner'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { FOCUS_RING } from '../ui/focusRing'
import { Input } from '../ui/Input'
import { SegmentedControl } from '../ui/SegmentedControl'

type FieldErrors = Partial<Record<string, string>>

interface FormValues {
  name: string
  type: ProxyType
  host: string
  port: string
  username: string
  password: string
  clearPassword: boolean
}

function initialValues(proxy: Proxy | null): FormValues {
  return {
    name: proxy?.name ?? '',
    type: proxy?.type ?? 'http',
    host: proxy?.host ?? '',
    port: proxy !== null ? String(proxy.port) : '8080',
    username: proxy?.username ?? '',
    // Password không bao giờ về renderer (D7): ô luôn trống khi sửa,
    // trống = giữ nguyên, có chữ = thay mới, clearPassword = xoá.
    password: '',
    clearPassword: false
  }
}

/** Lấy params.field từ lỗi VALIDATION_ERROR (cả AppError shared lẫn object qua preload). */
function validationField(err: unknown): string | null {
  if (typeof err !== 'object' || err === null) return null
  const record = err as { code?: unknown; params?: unknown }
  if (record.code !== 'VALIDATION_ERROR') return null
  if (typeof record.params !== 'object' || record.params === null) return 'input'
  const field = (record.params as { field?: unknown }).field
  return typeof field === 'string' ? field : 'input'
}

const INLINE_ERROR_FIELDS = ['name', 'type', 'host', 'port', 'username', 'password']

export interface ProxyFormProps {
  /** null = tạo mới. Form được mount lại theo key ở host nên state luôn sạch. */
  proxy: Proxy | null
  onDirtyChange: (dirty: boolean) => void
  onSaved: (proxy: Proxy, created: boolean) => void
  onDeleted: (id: string) => void
}

/** Form tạo/sửa proxy (SPEC 4.8, UI_SPEC 6.2). */
export function ProxyForm({
  proxy,
  onDirtyChange,
  onSaved,
  onDeleted
}: ProxyFormProps): React.JSX.Element {
  const isEdit = proxy !== null
  const create = useProxyStore((state) => state.create)
  const update = useProxyStore((state) => state.update)
  const remove = useProxyStore((state) => state.remove)
  const testById = useProxyStore((state) => state.test)
  const testingById = useProxyStore((state) =>
    proxy !== null ? state.testingIds.has(proxy.id) : false
  )
  const profiles = useProfileStore((state) => state.profiles)
  const loadProfiles = useProfileStore((state) => state.load)

  const [values, setValues] = useState<FormValues>(() => initialValues(proxy))
  // Mốc so sánh dirty: cập nhật sau khi lưu để form không còn coi là sửa dở.
  const [baseline, setBaseline] = useState<FormValues>(() => initialValues(proxy))
  const [authOpen, setAuthOpen] = useState(proxy?.username != null)
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [testingDraft, setTestingDraft] = useState(false)
  const [testResult, setTestResult] = useState<ProxyTestResult | null>(null)
  const [testWarning, setTestWarning] = useState<string | null>(null)
  const busyRef = useRef(false)
  const formRef = useRef<HTMLFormElement>(null)
  const valuesRef = useRef(values)
  useEffect(() => {
    valuesRef.current = values
  }, [values])

  const dirty = JSON.stringify(values) !== JSON.stringify(baseline)
  useEffect(() => {
    onDirtyChange(dirty)
  }, [dirty, onDirtyChange])

  const testing = testingDraft || testingById
  const busy = saving || deleting || testing

  const clearError = (field: string): void => {
    setErrors((current) => {
      if (current[field] === undefined) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  const patch = (part: Partial<FormValues>): void => {
    setValues((current) => ({ ...current, ...part }))
    for (const field of Object.keys(part)) clearError(field)
    // Cấu hình kết nối đổi → kết quả test cũ không còn đúng nữa.
    if (
      part.type !== undefined ||
      part.host !== undefined ||
      part.port !== undefined ||
      part.username !== undefined ||
      part.password !== undefined ||
      part.clearPassword !== undefined
    ) {
      setTestResult(null)
      setTestWarning(null)
    }
  }

  /** Dán nhanh: tách host:port[:user:pass] / type://user:pass@host:port điền vào form. */
  const applyParsed = (parsed: ParsedProxyString): void => {
    patch({
      host: parsed.host,
      port: String(parsed.port),
      ...(parsed.type !== undefined ? { type: parsed.type } : {}),
      ...(parsed.username !== undefined ? { username: parsed.username } : {}),
      ...(parsed.password !== undefined ? { password: parsed.password, clearPassword: false } : {})
    })
    if (parsed.username !== undefined || parsed.password !== undefined) setAuthOpen(true)
  }

  /**
   * Gõ tay cả chuỗi ghép vào ô Host: chỉ tách khi gõ xong (rời ô / Enter). Tách theo từng
   * phím thì "1.2.3.4:3128" bị cắt ngay ở "1.2.3.4:3", phần còn lại dính vào host.
   * Chuỗi lạ (parse null) giữ nguyên để người dùng tự sửa.
   */
  const splitTypedHost = (): void => {
    const parsed = parseProxyString(values.host)
    if (parsed !== null) applyParsed(parsed)
  }

  /** Hiện lỗi dưới field và đưa field đó vào tầm nhìn (form cuộn, nút Lưu ở cuối). */
  const showErrors = (next: FieldErrors): void => {
    setErrors(next)
    requestAnimationFrame(() => {
      const invalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
      invalid?.focus({ preventScroll: true })
      invalid?.scrollIntoView({ block: 'center' })
    })
  }

  const buildInput = (forTest: boolean): ProxyInput => ({
    // testDraft cho phép tên trống (S12); validate dùng tên tạm khi test.
    name: forTest && values.name.trim() === '' ? 'test' : values.name.trim(),
    type: values.type,
    host: values.host.trim(),
    // Chỉ nhận chữ số: Number() còn hiểu "1e3", "0x50", "".
    port: /^\d+$/.test(values.port.trim()) ? Number(values.port) : NaN,
    username: values.username.trim() === '' ? null : values.username.trim(),
    ...(values.password !== '' ? { password: values.password } : {}),
    ...(values.clearPassword ? { clearPassword: true } : {})
  })

  /** Validate trước khi gửi bằng đúng hàm shared main dùng (REVIEW C8). */
  const validate = (forTest: boolean): ProxyInput | null => {
    const input = buildInput(forTest)
    try {
      validateProxyInput(input)
    } catch (err) {
      const field = validationField(err) ?? 'input'
      if (INLINE_ERROR_FIELDS.includes(field)) {
        showErrors({ [field]: STRINGS.proxy.fieldErrors[field] ?? errorMessage(err) })
      } else {
        toastError(err)
      }
      return null
    }
    // Có mật khẩu (mới nhập hoặc đã lưu và không xoá) mà không có username
    // thì xác thực không dùng được (ghi chú S11) — chặn ngay ở form.
    const hasPassword =
      values.password !== '' || (proxy?.hasPassword === true && !values.clearPassword)
    if (hasPassword && values.username.trim() === '') {
      setAuthOpen(true)
      showErrors({ username: STRINGS.proxy.fieldErrors.username })
      return null
    }
    // Hai trường hợp forwarder chắc chắn từ chối lúc mở profile (S16) → báo ngay ở form.
    if (hasPassword && values.type === 'socks4') {
      setAuthOpen(true)
      showErrors({ password: STRINGS.proxy.socks4Password })
      return null
    }
    if ((values.type === 'http' || values.type === 'https') && values.username.includes(':')) {
      setAuthOpen(true)
      showErrors({ username: STRINGS.proxy.usernameColon })
      return null
    }
    setErrors({})
    return input
  }

  const connectionSnapshot = (v: FormValues): string =>
    JSON.stringify([v.type, v.host.trim(), v.port, v.username.trim(), v.password, v.clearPassword])

  /** Cấu hình kết nối trên form có khác bản đã lưu không (không tính tên). */
  const connectionChanged = (): boolean => {
    if (proxy === null) return true
    return (
      values.type !== proxy.type ||
      values.host.trim() !== proxy.host ||
      Number(values.port) !== proxy.port ||
      values.username.trim() !== (proxy.username ?? '') ||
      values.password !== '' ||
      values.clearPassword
    )
  }

  const handleTest = async (): Promise<void> => {
    if (busyRef.current) return
    const input = validate(true)
    if (input === null) return
    // Đã lưu + cấu hình không đổi → test bằng id (main dùng mật khẩu đã lưu).
    // Chưa lưu / đã đổi cấu hình → testDraft với dữ liệu trên form; riêng ca
    // proxy có mật khẩu đã lưu mà form để trống: testDraft sẽ test KHÔNG mật
    // khẩu nên phải yêu cầu nhập lại thay vì báo kết quả sai (ghi chú S12).
    const useSaved = proxy !== null && !connectionChanged()
    if (
      !useSaved &&
      proxy?.hasPassword === true &&
      values.password === '' &&
      !values.clearPassword
    ) {
      setTestResult(null)
      setTestWarning(STRINGS.proxy.testNeedPassword)
      return
    }
    const snapshot = connectionSnapshot(values)
    busyRef.current = true
    setTestResult(null)
    setTestWarning(null)
    try {
      let result: ProxyTestResult
      if (useSaved && proxy !== null) {
        result = await testById(proxy.id)
      } else {
        setTestingDraft(true)
        try {
          result = await window.api.proxies.testDraft(input)
        } finally {
          setTestingDraft(false)
        }
      }
      // Người dùng sửa cấu hình trong lúc test → kết quả là của cấu hình cũ, bỏ qua.
      if (connectionSnapshot(valuesRef.current) === snapshot) setTestResult(result)
    } catch (err) {
      const field = validationField(err)
      if (field !== null && INLINE_ERROR_FIELDS.includes(field)) {
        showErrors({ [field]: STRINGS.proxy.fieldErrors[field] ?? errorMessage(err) })
      }
      // Lỗi khác: store (test id) đã toast; testDraft thì toast tại đây.
      else if (!useSaved) toastError(err)
    } finally {
      busyRef.current = false
    }
  }

  const handleSave = async (): Promise<void> => {
    if (busyRef.current) return
    const input = validate(false)
    if (input === null) return
    busyRef.current = true
    setSaving(true)
    try {
      const saved = isEdit ? await update(proxy.id, input) : await create(input)
      pushToast({
        type: 'success',
        title: isEdit
          ? STRINGS.proxy.updatedToast(saved.name)
          : STRINGS.proxy.createdToast(saved.name)
      })
      // Chuẩn hoá form về đúng bản đã lưu: xoá ô password, hết dirty.
      const normalized: FormValues = {
        name: saved.name,
        type: saved.type,
        host: saved.host,
        port: String(saved.port),
        username: saved.username ?? '',
        password: '',
        clearPassword: false
      }
      setValues(normalized)
      setBaseline(normalized)
      onSaved(saved, !isEdit)
    } catch (err) {
      const field = validationField(err)
      if (field !== null && INLINE_ERROR_FIELDS.includes(field)) {
        showErrors({ [field]: STRINGS.proxy.fieldErrors[field] ?? errorMessage(err) })
      }
      // Lỗi khác store đã toast.
    } finally {
      busyRef.current = false
      setSaving(false)
    }
  }

  const handleReset = (): void => {
    setValues(baseline)
    setErrors({})
    setTestResult(null)
    setTestWarning(null)
    setShowPassword(false)
    setAuthOpen(baseline.username !== '')
  }

  const handleDelete = async (): Promise<void> => {
    if (proxy === null || busyRef.current) return
    const affected = profiles.filter((profile) => profile.proxyId === proxy.id).length
    const ok = await confirm({
      title: STRINGS.proxy.deleteTitle(proxy.name),
      message:
        affected > 0 ? STRINGS.proxy.deleteMessageAffected(affected) : STRINGS.proxy.deleteMessage,
      confirmText: STRINGS.proxy.delete,
      danger: true
    })
    if (!ok) return
    busyRef.current = true
    setDeleting(true)
    try {
      await remove(proxy.id)
      // Profile đang dùng proxy này đã bị gỡ proxy ở DB (FK SET NULL):
      // nạp lại để card mất dòng proxy ngay.
      await loadProfiles()
      pushToast({ type: 'warning', title: STRINGS.proxy.deletedToast(proxy.name) })
      onDeleted(proxy.id)
    } catch {
      // Store đã toast lỗi; giữ nguyên form.
    } finally {
      busyRef.current = false
      setDeleting(false)
    }
  }

  return (
    <form
      ref={formRef}
      data-testid="proxy-form"
      onSubmit={(event) => {
        event.preventDefault()
        void handleSave()
      }}
      className="flex h-full flex-col"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 className="text-md font-semibold text-[var(--text-primary)]">
          {isEdit ? STRINGS.proxy.formEditTitle : STRINGS.proxy.formCreateTitle}
        </h3>
        <Button
          variant="ghost"
          size="sm"
          loading={testing}
          disabled={saving || deleting}
          leftIcon={<RotateCw className="h-3.5 w-3.5" />}
          onClick={() => void handleTest()}
        >
          {testing ? STRINGS.proxy.testing : STRINGS.proxy.test}
        </Button>
      </div>

      {/* Ngay dưới nút Test: khung form chỉ cao 380px, để cuối form thì nằm dưới nếp cuộn. */}
      {(testWarning !== null || testResult !== null) && (
        <div className="mb-4">
          {testWarning !== null && (
            <AlertBanner variant="warning" title={testWarning} className="select-text" />
          )}
          {testResult !== null &&
            (testResult.ok ? (
              <div title={testResult.detail} className="select-text">
                <AlertBanner
                  variant="success"
                  title={STRINGS.proxy.testSuccess(
                    testResult.ip ?? '',
                    testResult.country,
                    testResult.latencyMs
                  )}
                />
              </div>
            ) : (
              <div title={testResult.detail} className="select-text">
                <AlertBanner
                  variant="danger"
                  title={STRINGS.proxy.testFailed(
                    STRINGS.proxy.testErrors[testResult.error ?? 'OTHER']
                  )}
                />
              </div>
            ))}
        </div>
      )}

      <div className="space-y-4">
        <Field label={STRINGS.proxy.nameLabel} required>
          <Input
            value={values.name}
            maxLength={80}
            placeholder={STRINGS.proxy.namePlaceholder}
            error={errors.name}
            onChange={(event) => patch({ name: event.target.value })}
          />
        </Field>

        <Field label={STRINGS.proxy.typeLabel}>
          <SegmentedControl<ProxyType>
            value={values.type}
            aria-label={STRINGS.proxy.typeLabel}
            options={PROXY_TYPES.map((type) => ({ value: type, label: type.toUpperCase() }))}
            onChange={(type) => patch({ type })}
            className="flex w-full [&>button]:flex-1"
          />
          {errors.type !== undefined && (
            <p role="alert" className="mt-1 text-sm text-[var(--danger)]">
              {errors.type}
            </p>
          )}
        </Field>

        <div className="grid grid-cols-[1fr_120px] gap-3">
          <Field label={STRINGS.proxy.hostLabel} required>
            <Input
              mono
              value={values.host}
              placeholder={STRINGS.proxy.hostPlaceholder}
              error={errors.host}
              className="select-text"
              onPaste={(event) => {
                const parsed = parseProxyString(event.clipboardData.getData('text'))
                if (parsed !== null) {
                  event.preventDefault()
                  applyParsed(parsed)
                }
              }}
              onChange={(event) => patch({ host: event.target.value })}
              onBlur={splitTypedHost}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) splitTypedHost()
              }}
            />
          </Field>
          <Field label={STRINGS.proxy.portLabel} required>
            <Input
              mono
              inputMode="numeric"
              value={values.port}
              error={errors.port}
              className="select-text"
              onChange={(event) => patch({ port: event.target.value })}
            />
          </Field>
        </div>

        <div>
          <button
            type="button"
            aria-expanded={authOpen}
            onClick={() => setAuthOpen((open) => !open)}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-1 py-1 text-sm font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:text-[var(--text-primary)]',
              FOCUS_RING
            )}
          >
            <ChevronDown
              className={cn(
                'h-3.5 w-3.5 transition-transform duration-150',
                !authOpen && '-rotate-90'
              )}
            />
            {STRINGS.proxy.authLabel}
          </button>
          {authOpen && (
            <div className="mt-2 grid grid-cols-2 gap-3">
              <Field label={STRINGS.proxy.usernameLabel}>
                <Input
                  value={values.username}
                  autoComplete="off"
                  error={errors.username}
                  onChange={(event) => patch({ username: event.target.value })}
                />
              </Field>
              <Field label={STRINGS.proxy.passwordLabel}>
                <div className="relative">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    value={values.password}
                    autoComplete="new-password"
                    placeholder={
                      proxy?.hasPassword === true && !values.clearPassword
                        ? STRINGS.proxy.passwordSavedPlaceholder
                        : undefined
                    }
                    error={errors.password}
                    className="pr-9"
                    onChange={(event) =>
                      patch({ password: event.target.value, clearPassword: false })
                    }
                  />
                  <button
                    type="button"
                    title={showPassword ? STRINGS.proxy.hidePassword : STRINGS.proxy.showPassword}
                    aria-label={
                      showPassword ? STRINGS.proxy.hidePassword : STRINGS.proxy.showPassword
                    }
                    onClick={() => setShowPassword((show) => !show)}
                    className={cn(
                      'absolute right-1.5 top-2 flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
                      FOCUS_RING
                    )}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {proxy?.hasPassword === true && !values.clearPassword && values.password === '' && (
                  <Button
                    variant="link"
                    className="mt-1 px-0 text-[var(--danger)] hover:text-[var(--danger)]"
                    onClick={() => patch({ clearPassword: true })}
                  >
                    {STRINGS.proxy.clearPassword}
                  </Button>
                )}
                {values.clearPassword && (
                  <p className="mt-1 text-sm text-[var(--warning)]">
                    {STRINGS.proxy.passwordWillClear}
                  </p>
                )}
              </Field>
            </div>
          )}
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 pt-4">
        <div>
          {isEdit && (
            <Button
              variant="danger"
              loading={deleting}
              disabled={saving || testing}
              leftIcon={<Trash2 className="h-4 w-4" />}
              onClick={() => void handleDelete()}
            >
              {STRINGS.proxy.delete}
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" disabled={busy} onClick={handleReset}>
            {STRINGS.proxy.cancel}
          </Button>
          <Button type="submit" loading={saving} disabled={deleting || testing}>
            {STRINGS.proxy.save}
          </Button>
        </div>
      </div>
    </form>
  )
}
