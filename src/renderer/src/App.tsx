import { useCallback, useEffect, useState } from 'react'
import type { BrowserInfo } from '@shared/types'
import { STRINGS } from './lib/strings'

// Trang tạm S05: JSON kết quả browsers.list() + nút Kiểm tra lại + min/max/close.
// Sẽ bị thay bằng App shell ở S07.
function App(): React.JSX.Element {
  const [browsers, setBrowsers] = useState<BrowserInfo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)

  const load = useCallback(async (): Promise<void> => {
    try {
      setBrowsers(await window.api.browsers.list())
      setError(null)
    } catch (err) {
      setError(JSON.stringify(err))
    }
  }, [])

  useEffect(() => {
    void load()
    const unsubscribe = window.api.on('browsers:updated', (list) => {
      setBrowsers(list)
    })
    return unsubscribe
  }, [load])

  const checkAgain = async (): Promise<void> => {
    setChecking(true)
    try {
      setBrowsers(await window.api.browsers.detect())
      setError(null)
    } catch (err) {
      setError(JSON.stringify(err))
    } finally {
      setChecking(false)
    }
  }

  const buttonClass =
    'rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] px-4 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'

  return (
    <div className="flex min-h-screen flex-col gap-6 bg-[var(--bg-base)] p-8 font-sans text-base text-[var(--text-primary)]">
      <h1 className="text-2xl font-semibold tracking-[-0.01em]">{STRINGS.app.detectorTitle}</h1>

      <div className="flex gap-3">
        <button type="button" className={buttonClass} onClick={() => void checkAgain()}>
          {checking ? STRINGS.app.checking : STRINGS.app.checkAgain}
        </button>
        <button
          type="button"
          className={buttonClass}
          onClick={() => void window.api.window.minimize()}
        >
          {STRINGS.app.minimize}
        </button>
        <button
          type="button"
          className={buttonClass}
          onClick={() => void window.api.window.toggleMaximize()}
        >
          {STRINGS.app.toggleMaximize}
        </button>
        <button type="button" className={buttonClass} onClick={() => void window.api.window.close()}>
          {STRINGS.app.close}
        </button>
      </div>

      {error !== null && (
        <pre className="select-text whitespace-pre-wrap rounded-lg border border-[var(--danger)] bg-[var(--bg-elevated)] p-4 font-mono text-sm text-[var(--danger)]">
          {error}
        </pre>
      )}

      <pre className="select-text whitespace-pre-wrap rounded-lg border border-[var(--border-default)] bg-[var(--bg-elevated)] p-4 font-mono text-sm text-[var(--text-primary)]">
        {browsers === null ? '...' : JSON.stringify(browsers, null, 2)}
      </pre>
    </div>
  )
}

export default App
