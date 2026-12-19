import { cn } from '../../lib/cn'
import { FOCUS_RING } from './focusRing'

export interface SwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  /** Nhãn cho screen reader khi không có chữ đi kèm. */
  'aria-label'?: string
  disabled?: boolean
  className?: string
}

/** Công tắc bật/tắt (UI_SPEC 5.7). */
export function Switch({
  checked,
  onChange,
  disabled = false,
  className,
  ...rest
}: SwitchProps): React.JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={rest['aria-label']}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors duration-150',
        FOCUS_RING,
        checked ? 'bg-[var(--accent-solid)]' : 'bg-[var(--border-strong)]',
        'disabled:cursor-not-allowed disabled:opacity-40',
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform duration-150',
          checked ? 'translate-x-[18px]' : 'translate-x-0.5'
        )}
      />
    </button>
  )
}
