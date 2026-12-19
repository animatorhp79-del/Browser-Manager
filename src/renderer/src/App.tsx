import { useEffect } from 'react'
import { Header } from './components/layout/Header'
import { Sidebar } from './components/layout/Sidebar'
import { StatusBar } from './components/layout/StatusBar'
import { TitleBar } from './components/layout/TitleBar'
import { ProfileGrid } from './components/profile/ProfileGrid'
import { ProfileModal } from './components/profile/ProfileModal'
import { ConfirmHost } from './components/ui/ConfirmDialog'
import { ToastStack } from './components/ui/ToastStack'
import { errorMessage } from './lib/errors'
import { useBrowserStore } from './stores/useBrowserStore'
import { useConfirmStore } from './stores/useConfirmStore'
import { useProfileStore } from './stores/useProfileStore'
import { useProxyStore } from './stores/useProxyStore'
import { pushToast } from './stores/useToastStore'
import { useUIStore } from './stores/useUIStore'

// Chỉ hiện cảnh báo khởi động (vd DB_CORRUPTED) một lần, kể cả khi
// StrictMode chạy effect 2 lần ở dev.
let startupWarningsShown = false

async function showStartupWarnings(): Promise<void> {
  if (startupWarningsShown) return
  startupWarningsShown = true
  try {
    const warnings = await window.api.app.getStartupWarnings()
    for (const code of warnings) {
      // Mất dữ liệu cũ là chuyện lớn: để người dùng tự đóng, không tự tắt sau 6s.
      pushToast({ type: 'warning', title: errorMessage({ code }), duration: null })
    }
  } catch (err) {
    console.error('[startup] Không đọc được cảnh báo khởi động:', err)
  }
}

/** Khung ứng dụng (UI_SPEC 4.1) + lưới profile thật (S10). */
function App(): React.JSX.Element {
  const loadBrowsers = useBrowserStore((state) => state.load)
  const loadProfiles = useProfileStore((state) => state.load)
  const loadProxies = useProxyStore((state) => state.load)
  const syncTheme = useUIStore((state) => state.syncTheme)

  useEffect(() => {
    void loadBrowsers()
    void loadProfiles()
    void loadProxies()
    void syncTheme()
    void showStartupWarnings()
  }, [loadBrowsers, loadProfiles, loadProxies, syncTheme])

  // Ctrl+N mở tạo profile, chỉ khi không có modal/confirm nào đang mở.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!event.ctrlKey || event.altKey || event.metaKey) return
      if (event.key.toLowerCase() !== 'n') return
      if (useUIStore.getState().modal.type !== 'none') return
      if (useConfirmStore.getState().open) return
      event.preventDefault()
      useUIStore.getState().openModal('profile-create')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-base)] font-sans text-base text-[var(--text-primary)]">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="flex min-w-0 flex-1 flex-col">
          <Header />
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-8 pb-6">
            <ProfileGrid />
          </div>
        </main>
      </div>
      <StatusBar />
      <ProfileModal />
      <ToastStack />
      <ConfirmHost />
    </div>
  )
}

export default App
