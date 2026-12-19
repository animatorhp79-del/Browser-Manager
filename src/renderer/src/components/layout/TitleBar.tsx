import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Copy, Layers, Minus, Square, X } from 'lucide-react'
import { EVENTS } from '@shared/ipc'
import { cn } from '../../lib/cn'
import { STRINGS } from '../../lib/strings'

const DRAG = { WebkitAppRegion: 'drag' } as CSSProperties
const NO_DRAG = { WebkitAppRegion: 'no-drag' } as CSSProperties

interface WinBtnProps {
  label: string
  close?: boolean
  onClick: () => void
  children: ReactNode
}

function WinBtn({ label, close = false, onClick, children }: WinBtnProps): React.JSX.Element {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cn(
        'flex h-10 w-11 items-center justify-center text-[var(--text-secondary)] transition-colors duration-150',
        // Ring nằm trong nút: ring ngoài sẽ bị mép cửa sổ cắt mất.
        'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent-solid)]',
        close
          ? 'hover:bg-[var(--danger)] hover:text-white'
          : 'hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
      )}
    >
      {children}
    </button>
  )
}

/**
 * Thanh tiêu đề tự vẽ (UI_SPEC 4.2). KHÔNG gắn onDoubleClick vào vùng drag:
 * Windows tự xử lý double-click = maximize/restore (REVIEW D15).
 */
export function TitleBar(): React.JSX.Element {
  const [isMaximized, setIsMaximized] = useState(false)

  useEffect(() => {
    let cancelled = false
    window.api.window
      .isMaximized()
      .then((value) => {
        if (!cancelled) setIsMaximized(value)
      })
      .catch((err: unknown) => {
        console.error('[window] Không lấy được trạng thái phóng to:', err)
      })
    const unsubscribe = window.api.on(EVENTS.windowMaximizedChanged, ({ isMaximized: value }) => {
      setIsMaximized(value)
    })
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  return (
    <div
      style={DRAG}
      className="flex h-10 shrink-0 select-none items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-base)] pl-3"
    >
      <div className="flex items-center gap-2">
        <div className="flex h-5 w-5 items-center justify-center rounded-sm bg-gradient-to-br from-[var(--accent-from)] to-[var(--accent-to)]">
          <Layers className="h-3 w-3 text-white" />
        </div>
        <span className="text-base font-semibold tracking-tight">{STRINGS.app.name}</span>
      </div>
      <div className="flex items-center" style={NO_DRAG}>
        <WinBtn label={STRINGS.app.minimize} onClick={() => void window.api.window.minimize()}>
          <Minus className="h-3.5 w-3.5" />
        </WinBtn>
        <WinBtn
          label={isMaximized ? STRINGS.app.restore : STRINGS.app.maximize}
          onClick={() => void window.api.window.toggleMaximize()}
        >
          {isMaximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
        </WinBtn>
        <WinBtn label={STRINGS.app.close} close onClick={() => void window.api.window.close()}>
          <X className="h-3.5 w-3.5" />
        </WinBtn>
      </div>
    </div>
  )
}
