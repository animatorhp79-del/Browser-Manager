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
}

/** Bộ lọc phân đoạn (UI_SPEC 5.14). */
export function SegmentedControl<T>({
  value,
  options,
  onChange,
  className,
  ...rest
}: SegmentedControlProps<T>): React.JSX.Element {
  return (
    <div
      role="group"
      aria-label={rest['aria-label']}
      className={cn(
        'inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1',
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
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150',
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
