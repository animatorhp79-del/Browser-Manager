import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface FieldProps {
  label: ReactNode
  required?: boolean
  htmlFor?: string
  hint?: ReactNode
  className?: string
  children: ReactNode
}

/** Nhãn + control trong form (UI_SPEC 5.15). */
export function Field({
  label,
  required = false,
  htmlFor,
  hint,
  className,
  children
}: FieldProps): React.JSX.Element {
  return (
    <div className={className}>
      <label
        htmlFor={htmlFor}
        className="mb-2 block text-sm font-medium text-[var(--text-secondary)]"
      >
        {label}
        {required && (
          <span aria-hidden="true" className="ml-1 text-[var(--danger)]">
            *
          </span>
        )}
      </label>
      {children}
      {hint !== undefined && (
        <p className={cn('mt-1 text-sm text-[var(--text-muted)]')}>{hint}</p>
      )}
    </div>
  )
}
