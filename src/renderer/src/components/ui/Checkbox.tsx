import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { cn } from '../../lib/cn'
import { FOCUS_RING } from './focusRing'

/** Ô vuông hiển thị thuần (dùng lại trong CheckCard). */
export function CheckboxVisual({ checked }: { checked: boolean }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border transition-colors duration-150',
        checked
          ? 'border-[var(--accent-solid)] bg-[var(--accent-solid)]'
          : 'border-[var(--border-strong)] bg-transparent'
      )}
    >
      {checked && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
    </span>
  )
}

export interface CheckboxProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label?: ReactNode
  disabled?: boolean
  className?: string
}

/** Checkbox inline (UI_SPEC 5.5A) — button để có sẵn Tab + Space/Enter. */
export function Checkbox({
  checked,
  onChange,
  label,
  disabled = false,
  className
}: CheckboxProps): React.JSX.Element {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'inline-flex items-center gap-2 rounded-md text-left text-base text-[var(--text-primary)] transition-colors duration-150',
        FOCUS_RING,
        'disabled:cursor-not-allowed disabled:opacity-40',
        className
      )}
    >
      <CheckboxVisual checked={checked} />
      {label !== undefined && <span>{label}</span>}
    </button>
  )
}
