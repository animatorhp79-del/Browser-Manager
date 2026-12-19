import { useEffect } from 'react'
import { Layers, Plus } from 'lucide-react'
import { STRINGS } from './lib/strings'
import { Header } from './components/layout/Header'
import { Sidebar } from './components/layout/Sidebar'
import { StatusBar } from './components/layout/StatusBar'
import { TitleBar } from './components/layout/TitleBar'
import { Button } from './components/ui/Button'
import { ConfirmHost } from './components/ui/ConfirmDialog'
import { EmptyState } from './components/ui/EmptyState'
import { ToastStack } from './components/ui/ToastStack'
import { errorMessage } from './lib/errors'
import { useBrowserStore } from './stores/useBrowserStore'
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

/** Khung ứng dụng (UI_SPEC 4.1). Vùng content là EmptyState placeholder tới S10. */
function App(): React.JSX.Element {
  const loadBrowsers = useBrowserStore((state) => state.load)
  const syncTheme = useUIStore((state) => state.syncTheme)
  const openModal = useUIStore((state) => state.openModal)

  useEffect(() => {
    void loadBrowsers()
    void syncTheme()
    void showStartupWarnings()
  }, [loadBrowsers, syncTheme])

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-base)] font-sans text-base text-[var(--text-primary)]">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="flex min-w-0 flex-1 flex-col">
          <Header />
          <div className="min-h-0 flex-1 overflow-y-auto px-8 pb-6">
            <EmptyState
              icon={<Layers />}
              title={STRINGS.profile.emptyTitle}
              description={STRINGS.profile.emptyDescription}
              action={
                <Button
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={() => openModal('profile-create')}
                >
                  {STRINGS.profile.createFirst}
                </Button>
              }
            />
          </div>
        </main>
      </div>
      <StatusBar />
      <ToastStack />
      <ConfirmHost />
    </div>
  )
}

export default App
