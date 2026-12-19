import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { CheckboxVisual } from './Checkbox'
import { FOCUS_RING } from './focusRing'

export interface CheckCardProps {
  checked: boolean
  onChange: (checked: boolean) => void
  icon?: ReactNode
  title: ReactNode
  desc?: ReactNode
  disabled?: boolean
  className?: string
}

/** Checkcard tuỳ chọn trong modal (UI_SPEC 5.5B). */
export function CheckCard({
  checked,
  onChange,
  icon,
  title,
  desc,
  disabled = false,
  className
}: CheckCardProps): React.JSX.Element {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex w-full items-start gap-3 rounded-md border p-3 text-left transition-colors duration-150',
        FOCUS_RING,
        checked
          ? 'border-[var(--accent-solid)] bg-[var(--accent-soft)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]',
        'disabled:cursor-not-allowed disabled:opacity-40',
        className
      )}
    >
      <span className="mt-0.5">
        <CheckboxVisual checked={checked} />
      </span>
      {icon !== undefined && <span className="shrink-0 text-[var(--text-secondary)]">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium text-[var(--text-primary)]">{title}</span>
        {desc !== undefined && (
          <span className="mt-0.5 block text-xs font-semibold text-[var(--text-muted)]">{desc}</span>
        )}
      </span>
    </button>
  )
}
