import { useEffect, useRef, useState } from 'react'
import { Eye, EyeOff, Plus, Search } from 'lucide-react'
import { STRINGS } from '../../lib/strings'
import { useBrowserStore } from '../../stores/useBrowserStore'
import { useFilteredNativeProfiles } from '../../stores/useNativeProfileStore'
import { useFilteredProfiles } from '../../stores/useProfileStore'
import { useUIStore, type SourceFilter, type StatusFilter } from '../../stores/useUIStore'
import { Button } from '../ui/Button'
import { IconButton } from '../ui/IconButton'
import { Input } from '../ui/Input'
import { SegmentedControl } from '../ui/SegmentedControl'

/** Header main content (UI_SPEC 4.4). Subtitle theo số profile đã lọc (S10). */
export function Header(): React.JSX.Element {
  const browsers = useBrowserStore((state) => state.browsers)
  const activeBrowser = useUIStore((state) => state.activeBrowser)
  const storeSearch = useUIStore((state) => state.search)
  const setSearch = useUIStore((state) => state.setSearch)
  const statusFilter = useUIStore((state) => state.statusFilter)
  const setStatusFilter = useUIStore((state) => state.setStatusFilter)
  const sourceFilter = useUIStore((state) => state.sourceFilter)
  const setSourceFilter = useUIStore((state) => state.setSourceFilter)
  const hideEmails = useUIStore((state) => state.hideEmails)
  const toggleHideEmails = useUIStore((state) => state.toggleHideEmails)
  const openModal = useUIStore((state) => state.openModal)
  const filteredCount = useFilteredProfiles().length + useFilteredNativeProfiles().length

  // Giá trị gõ giữ ở state cục bộ, chỉ debounce khi đẩy vào store:
  // gõ tiếng Việt bằng Unikey/EVKey không bị khựng hay mất dấu.
  const [searchText, setSearchText] = useState(storeSearch)
  const lastPushed = useRef(storeSearch)

  useEffect(() => {
    if (searchText === lastPushed.current) return
    const timer = setTimeout(() => {
      lastPushed.current = searchText
      setSearch(searchText)
    }, 150)
    return () => clearTimeout(timer)
  }, [searchText, setSearch])

  // Store bị đổi từ nơi khác (vd xoá bộ lọc ở S10) thì ô nhập theo kịp.
  useEffect(() => {
    if (storeSearch !== lastPushed.current) {
      lastPushed.current = storeSearch
      setSearchText(storeSearch)
    }
  }, [storeSearch])

  const activeName = browsers.find((browser) => browser.id === activeBrowser)?.displayName

  return (
    <div className="shrink-0 px-8 pb-3 pt-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.01em]">
            {activeName ?? STRINGS.header.allProfiles}
          </h1>
          <p className="mt-1 text-base text-[var(--text-muted)]">
            {STRINGS.header.foundCount(filteredCount)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <IconButton
            label={hideEmails ? STRINGS.header.showEmails : STRINGS.header.hideEmails}
            aria-pressed={hideEmails}
            onClick={() => void toggleHideEmails()}
          >
            {hideEmails ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </IconButton>
          <Button
            leftIcon={<Plus className="h-4 w-4" />}
            title={STRINGS.shortcuts.createProfile}
            onClick={() => openModal('profile-create')}
            className="px-4 py-2.5"
          >
            {STRINGS.header.createProfile}
          </Button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="min-w-[220px] max-w-md flex-1">
          <Input
            data-testid="profile-search"
            title={STRINGS.shortcuts.search}
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder={STRINGS.header.searchPlaceholder}
            aria-label={STRINGS.header.searchLabel}
            leftIcon={<Search className="h-4 w-4" />}
            className="bg-[var(--bg-elevated)] py-2"
          />
        </div>
        <SegmentedControl<SourceFilter>
          aria-label={STRINGS.header.sourceLabel}
          value={sourceFilter}
          onChange={setSourceFilter}
          options={[
            { value: 'all', label: STRINGS.header.sourceAll },
            { value: 'app', label: STRINGS.header.sourceApp },
            { value: 'native', label: STRINGS.header.sourceNative }
          ]}
        />
        <SegmentedControl<StatusFilter>
          aria-label={STRINGS.header.filterLabel}
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: STRINGS.header.filterAll },
            { value: 'running', label: STRINGS.header.filterRunning },
            { value: 'closed', label: STRINGS.header.filterClosed }
          ]}
        />
      </div>
    </div>
  )
}
