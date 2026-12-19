import { forwardRef, useId, type SelectHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'
import { useFieldId } from './fieldContext'

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  error?: string
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { error, className, id, children, ...rest },
  ref
) {
  const autoId = useId()
  const fieldId = useFieldId()
  const selectId = id ?? fieldId ?? autoId
  const errorId = `${selectId}-error`
  const hasError = error !== undefined && error !== ''
  return (
    <div className="w-full">
      <select
        ref={ref}
        id={selectId}
        aria-invalid={hasError || undefined}
        aria-describedby={hasError ? errorId : undefined}
        className={cn(
          'w-full rounded-md border bg-[var(--bg-surface)] px-3 py-2 text-base text-[var(--text-primary)]',
          'outline-none transition-all duration-150',
          'disabled:cursor-not-allowed disabled:opacity-40',
          hasError
            ? 'border-[var(--danger)] focus:border-[var(--danger)] focus:shadow-glow-danger'
            : 'border-[var(--border-subtle)] focus:border-[var(--accent-solid)] focus:shadow-glow',
          className
        )}
        {...rest}
      >
        {children}
      </select>
      {hasError && (
        <p id={errorId} role="alert" className="mt-1 break-words text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  )
})
