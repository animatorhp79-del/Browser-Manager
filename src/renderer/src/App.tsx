import { useEffect, useState } from 'react'
import {
  EyeOff,
  Globe,
  Layers,
  MapPinOff,
  Minus,
  Pencil,
  Plus,
  Search,
  Square,
  Trash2,
  X
} from 'lucide-react'
import type { BrowserId, Theme } from '@shared/types'
import { STRINGS } from './lib/strings'
import { BrowserIcon } from './components/BrowserIcon'
import { AlertBanner } from './components/ui/AlertBanner'
import { Badge } from './components/ui/Badge'
import { Button } from './components/ui/Button'
import { CheckCard } from './components/ui/CheckCard'
import { Checkbox } from './components/ui/Checkbox'
import { EmptyState } from './components/ui/EmptyState'
import { Field } from './components/ui/Field'
import { IconButton } from './components/ui/IconButton'
import { InfoRow } from './components/ui/InfoRow'
import { Input } from './components/ui/Input'
import { Modal } from './components/ui/Modal'
import { ProxyBadge } from './components/ui/ProxyBadge'
import { RadioCard } from './components/ui/RadioCard'
import { SectionLabel } from './components/ui/SectionLabel'
import { SegmentedControl } from './components/ui/SegmentedControl'
import { Select } from './components/ui/Select'
import { Skeleton } from './components/ui/Skeleton'
import { Spinner } from './components/ui/Spinner'
import { StatusDot } from './components/ui/StatusDot'
import { Switch } from './components/ui/Switch'
import { Textarea } from './components/ui/Textarea'

const S = STRINGS.storybook

function Section({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 shadow-[var(--shadow-sm)]">
      <SectionLabel className="mb-4 px-0">{title}</SectionLabel>
      {children}
    </section>
  )
}

// Trang tạm S06: Storybook mini mọi UI primitive. Sẽ bị thay bằng App shell ở S07.
function App(): React.JSX.Element {
  const [theme, setTheme] = useState<Theme>('dark')
  const [loadingClicks, setLoadingClicks] = useState(0)
  const [name, setName] = useState('')
  const [notes, setNotes] = useState('')
  const [proxy, setProxy] = useState('')
  const [incognito, setIncognito] = useState(true)
  const [blockLocation, setBlockLocation] = useState(false)
  const [remember, setRemember] = useState(false)
  const [browser, setBrowser] = useState<BrowserId>('chrome')
  const [switchOn, setSwitchOn] = useState(true)
  const [filter, setFilter] = useState<'all' | 'running' | 'stopped'>('all')
  const [modalA, setModalA] = useState(false)
  const [modalB, setModalB] = useState(false)

  useEffect(() => {
    if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light')
    else document.documentElement.removeAttribute('data-theme')
  }, [theme])

  return (
    <div className="min-h-screen bg-[var(--bg-base)] p-8 font-sans text-base text-[var(--text-primary)]">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.01em]">{S.title}</h1>
          <p className="mt-1 text-base text-[var(--text-muted)]">{S.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <SegmentedControl
            aria-label={S.themeDark}
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'dark', label: S.themeDark },
              { value: 'light', label: S.themeLight }
            ]}
          />
          <IconButton label={STRINGS.app.minimize} onClick={() => void window.api.window.minimize()}>
            <Minus className="h-4 w-4" />
          </IconButton>
          <IconButton
            label={STRINGS.app.toggleMaximize}
            onClick={() => void window.api.window.toggleMaximize()}
          >
            <Square className="h-4 w-4" />
          </IconButton>
          <IconButton
            label={STRINGS.app.close}
            variant="danger"
            onClick={() => void window.api.window.close()}
          >
            <X className="h-4 w-4" />
          </IconButton>
        </div>
      </header>

      <main className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Section title={S.sectionButtons}>
          <div className="flex flex-wrap items-center gap-2">
            <Button leftIcon={<Plus className="h-4 w-4" />}>{S.createProfile}</Button>
            <Button variant="ghost">{S.cancel}</Button>
            <Button variant="danger" leftIcon={<Square className="h-3.5 w-3.5" />}>
              {S.closeLink}
            </Button>
            <Button variant="link">{S.closeLink}</Button>
            <Button size="sm">{S.save}</Button>
            <Button variant="ghost" size="sm">
              {S.cancel}
            </Button>
            <Button disabled>{S.createProfile}</Button>
            <Button
              data-testid="loading-button"
              loading
              onClick={() => setLoadingClicks((n) => n + 1)}
            >
              {S.loadingButton}
            </Button>
            <span data-testid="loading-clicks" className="text-sm text-[var(--text-muted)]">
              {S.clickCount} {loadingClicks}
            </span>
            <IconButton label={S.edit}>
              <Pencil className="h-4 w-4" />
            </IconButton>
            <IconButton label={S.delete} variant="danger">
              <Trash2 className="h-4 w-4" />
            </IconButton>
            <IconButton label={S.edit} disabled>
              <Pencil className="h-4 w-4" />
            </IconButton>
            <Spinner />
            <Spinner size="lg" />
          </div>
        </Section>

        <Section title={S.sectionInputs}>
          <div className="space-y-4">
            <Field label={S.nameLabel} required>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={S.namePlaceholder}
              />
            </Field>
            <Input leftIcon={<Search className="h-4 w-4" />} placeholder={S.searchPlaceholder} />
            <Field label={S.hostLabel}>
              <Input mono placeholder="127.0.0.1:8080" />
            </Field>
            <Field label={S.errorLabel}>
              <Input data-testid="error-input" defaultValue="Shop A" error={S.longError} />
            </Field>
            <Field label={S.notesLabel}>
              <Textarea
                data-testid="notes-textarea"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={20}
                placeholder={S.notesPlaceholder}
              />
            </Field>
            <Field label={S.proxyLabel}>
              <Select value={proxy} onChange={(e) => setProxy(e.target.value)}>
                <option value="">{S.noProxy}</option>
                <option value="p1">proxy-1.example.com:8080</option>
                <option value="p2">proxy-2.example.com:1080</option>
              </Select>
            </Field>
            <Input disabled placeholder={S.namePlaceholder} />
          </div>
        </Section>

        <Section title={S.sectionChoices}>
          <div className="space-y-3">
            <CheckCard
              checked={incognito}
              onChange={setIncognito}
              icon={<EyeOff className="h-4 w-4" />}
              title={S.incognito}
              desc={S.incognitoDesc}
            />
            <CheckCard
              checked={blockLocation}
              onChange={setBlockLocation}
              icon={<MapPinOff className="h-4 w-4" />}
              title={S.blockLocation}
              desc={S.blockLocationDesc}
            />
            <Checkbox checked={remember} onChange={setRemember} label={S.remember} />
            <div>
              <SectionLabel className="mb-2 px-0">{S.chooseBrowser}</SectionLabel>
              <div role="radiogroup" aria-label={S.chooseBrowser} className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'chrome', label: 'Chrome', warning: false },
                    { id: 'edge', label: 'Edge', warning: false },
                    { id: 'coccoc', label: 'Cốc Cốc', warning: true }
                  ] as const
                ).map((b) => (
                  <RadioCard
                    key={b.id}
                    value={b.id}
                    selected={browser === b.id}
                    onChange={setBrowser}
                    warning={b.warning}
                  >
                    <BrowserIcon id={b.id} size={26} />
                    <span className="text-sm font-medium">{b.label}</span>
                  </RadioCard>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Switch checked={switchOn} onChange={setSwitchOn} aria-label={S.switchLabel} />
              <span>{S.switchLabel}</span>
              <Switch checked={false} onChange={() => undefined} aria-label={S.switchLabel} disabled />
            </div>
            <SegmentedControl
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: S.filterAll },
                { value: 'running', label: S.filterRunning },
                { value: 'stopped', label: S.filterStopped }
              ]}
            />
          </div>
        </Section>

        <Section title={S.sectionDisplay}>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{S.badgeNeutral}</Badge>
              <Badge variant="accent">{S.badgeAccent}</Badge>
              <Badge variant="success">{S.running}</Badge>
              <Badge variant="warning">{S.filterStopped}</Badge>
              <Badge variant="danger">{S.delete}</Badge>
              <Badge variant="info">{S.filterAll}</Badge>
              <ProxyBadge type="http" />
              <ProxyBadge type="https" />
              <ProxyBadge type="socks4" />
              <ProxyBadge type="socks5" />
              <BrowserIcon id="chrome" size={22} />
              <BrowserIcon id="edge" size={22} />
              <BrowserIcon id="edge" size={18} />
              <BrowserIcon id="coccoc" size={22} />
            </div>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-2">
                <StatusDot running /> {S.running}
              </span>
              <span className="inline-flex items-center gap-2">
                <StatusDot running={false} /> {S.stopped}
              </span>
            </div>
            <AlertBanner variant="danger" title={S.alertDangerTitle} description={S.alertDangerDesc} />
            <AlertBanner variant="warning" title={S.alertWarningTitle} description={S.alertWarningDesc} />
            <AlertBanner variant="info" title={S.alertInfoTitle} description={S.alertInfoDesc} />
            <div className="space-y-3 rounded-xl bg-[var(--bg-surface)] p-3">
              <InfoRow icon={<Globe className="h-4 w-4" />} label={S.infoBrowser} value="Chrome 159.0.8154.110" />
              <InfoRow
                label={S.infoPath}
                mono
                value="C:\Users\Admin\AppData\Roaming\Browser Manager\profiles\chrome\shop-a-tai-khoan-chinh-rat-dai"
              />
              <InfoRow label={S.infoPid} mono value="12345" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-20 w-full" />
            </div>
            <EmptyState
              className="py-8"
              icon={<Layers />}
              title={S.emptyTitle}
              description={S.emptyDesc}
              action={
                <Button leftIcon={<Plus className="h-4 w-4" />}>{S.createProfile}</Button>
              }
            />
          </div>
        </Section>

        <Section title={S.sectionModal}>
          <Button data-testid="open-modal-a" onClick={() => setModalA(true)}>
            {S.openModalA}
          </Button>
        </Section>
      </main>

      <Modal
        open={modalA}
        onClose={() => setModalA(false)}
        width={440}
        title={S.modalATitle}
        subtitle={S.modalASubtitle}
        data-testid="modal-a"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalA(false)}>
              {S.cancel}
            </Button>
            <Button onClick={() => setModalA(false)}>{S.save}</Button>
          </>
        }
      >
        <Button data-testid="open-modal-b" onClick={() => setModalB(true)}>
          {S.openModalB}
        </Button>
      </Modal>

      <Modal
        open={modalB}
        onClose={() => setModalB(false)}
        width={440}
        title={S.modalBTitle}
        data-testid="modal-b"
        footer={
          <Button variant="ghost" onClick={() => setModalB(false)}>
            {S.closeLink}
          </Button>
        }
      >
        <p className="mb-3 text-base text-[var(--text-secondary)]">{S.modalBBody}</p>
        <Input data-testid="modal-b-input" placeholder={S.modalInputPlaceholder} />
      </Modal>
    </div>
  )
}

export default App
