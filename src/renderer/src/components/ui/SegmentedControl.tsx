import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { FOCUS_RING } from './focusRing'

export interface SegmentedOption<T> {
  value: T
  label: ReactNode
}

export interface SegmentedControlProps<T> {
  value: T
  options: readonly SegmentedOption<T>[]
  onChange: (value: T) => void
  'aria-label'?: string
  className?: string
  /** Khoá cả bộ lọc (S21: lọc trạng thái khi xem profile gốc). */
  disabled?: boolean
  title?: string
}

/** Bộ lọc phân đoạn (UI_SPEC 5.14). */
export function SegmentedControl<T>({
  value,
  options,
  onChange,
  className,
  disabled = false,
  title,
  ...rest
}: SegmentedControlProps<T>): React.JSX.Element {
  return (
    <div
      role="group"
      aria-label={rest['aria-label']}
      aria-disabled={disabled || undefined}
      title={title}
      className={cn(
        'inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1',
        disabled && 'opacity-50',
        className
      )}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={String(option.value)}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium transition-colors duration-150 disabled:cursor-not-allowed',
              FOCUS_RING,
              active
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
