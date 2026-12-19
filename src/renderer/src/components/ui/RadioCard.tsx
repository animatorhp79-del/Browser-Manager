import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { FOCUS_RING } from './focusRing'

export interface RadioCardProps<T> {
  value: T
  selected: boolean
  onChange: (value: T) => void
  /** Badge cảnh báo góc trên phải (vd trình duyệt chưa cài, UI_SPEC 5.6). */
  warning?: boolean
  disabled?: boolean
  className?: string
  children: ReactNode
}

/** Thẻ chọn một trong nhiều (UI_SPEC 5.6). Cha bọc bằng role="radiogroup". */
export function RadioCard<T>({
  value,
  selected,
  onChange,
  warning = false,
  disabled = false,
  className,
  children
}: RadioCardProps<T>): React.JSX.Element {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={() => onChange(value)}
      className={cn(
        'relative flex flex-col items-center gap-1.5 rounded-md border p-3 transition-all duration-150',
        FOCUS_RING,
        selected
          ? 'border-[var(--accent-solid)] bg-[var(--accent-soft)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]',
        'disabled:cursor-not-allowed disabled:opacity-40',
        className
      )}
    >
      {children}
      {warning && (
        <span
          aria-hidden="true"
          className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--warning)] text-[10px] font-semibold text-black"
        >
          !
        </span>
      )}
    </button>
  )
}
