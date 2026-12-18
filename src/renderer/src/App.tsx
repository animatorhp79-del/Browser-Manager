import { useState } from 'react'
import { cn } from './lib/cn'
import type { AppSettings } from '@shared/types'

const BG_TOKENS = ['--bg-base', '--bg-elevated', '--bg-surface', '--bg-hover', '--bg-active']
const TEXT_TOKENS = ['--text-primary', '--text-secondary', '--text-muted']
const SEMANTIC_TOKENS = ['--success', '--warning', '--danger', '--info']

function App(): React.JSX.Element {
  const [theme, setTheme] = useState<AppSettings['theme']>('dark')

  const toggleTheme = (): void => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    if (next === 'light') {
      document.documentElement.setAttribute('data-theme', 'light')
    } else {
      document.documentElement.removeAttribute('data-theme')
    }
  }

  return (
    <div className="flex min-h-screen flex-col gap-6 bg-[var(--bg-base)] p-8 font-sans text-base text-[var(--text-primary)]">
      <h1 className="text-2xl font-semibold tracking-[-0.01em]">Browser Manager — Token Preview</h1>

      <section className="flex flex-col gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.05em] text-[var(--text-secondary)]">
          Background
        </h2>
        <div className="flex gap-3">
          {BG_TOKENS.map((token) => (
            <div key={token} className="flex flex-col gap-1">
              <div
                className={cn(
                  'h-16 w-24 rounded-lg border border-[var(--border-default)]',
                  token === '--bg-base' && 'bg-[var(--bg-base)]',
                  token === '--bg-elevated' && 'bg-[var(--bg-elevated)]',
                  token === '--bg-surface' && 'bg-[var(--bg-surface)]',
                  token === '--bg-hover' && 'bg-[var(--bg-hover)]',
                  token === '--bg-active' && 'bg-[var(--bg-active)]'
                )}
              />
              <span className="font-mono text-sm text-[var(--text-muted)]">{token}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.05em] text-[var(--text-secondary)]">
          Text
        </h2>
        {TEXT_TOKENS.map((token) => (
          <p
            key={token}
            className={cn(
              'text-md',
              token === '--text-primary' && 'text-[var(--text-primary)]',
              token === '--text-secondary' && 'text-[var(--text-secondary)]',
              token === '--text-muted' && 'text-[var(--text-muted)]'
            )}
          >
            {token} — Quản lý profile trình duyệt
          </p>
        ))}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.05em] text-[var(--text-secondary)]">
          Semantic
        </h2>
        <div className="flex gap-3">
          {SEMANTIC_TOKENS.map((token) => (
            <div key={token} className="flex flex-col gap-1">
              <div
                className={cn(
                  'h-16 w-24 rounded-lg',
                  token === '--success' && 'bg-[var(--success)]',
                  token === '--warning' && 'bg-[var(--warning)]',
                  token === '--danger' && 'bg-[var(--danger)]',
                  token === '--info' && 'bg-[var(--info)]'
                )}
              />
              <span className="font-mono text-sm text-[var(--text-muted)]">{token}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="flex gap-3">
        <button
          type="button"
          className="rounded-md bg-gradient-to-r from-[var(--accent-from)] to-[var(--accent-to)] px-4 py-2 font-medium text-white"
        >
          Nút gradient
        </button>
        <button
          type="button"
          onClick={toggleTheme}
          className="rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] px-4 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
        >
          Đổi theme: {theme === 'dark' ? 'Light' : 'Dark'}
        </button>
      </div>
    </div>
  )
}

export default App
