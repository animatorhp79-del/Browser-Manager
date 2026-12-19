import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { useFieldId } from './fieldContext'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  mono?: boolean
  leftIcon?: ReactNode
  error?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { mono = false, leftIcon, error, className, id, ...rest },
  ref
) {
  const autoId = useId()
  const fieldId = useFieldId()
  const inputId = id ?? fieldId ?? autoId
  const errorId = `${inputId}-error`
  const hasError = error !== undefined && error !== ''
  return (
    <div className="w-full">
      <div className="relative">
        {leftIcon !== undefined && (
          <span className="pointer-events-none absolute left-3 top-1/2 flex -translate-y-1/2 text-[var(--text-muted)]">
            {leftIcon}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? errorId : undefined}
          className={cn(
            'w-full rounded-md border bg-[var(--bg-surface)] px-3 py-2 text-base text-[var(--text-primary)]',
            'placeholder:text-[var(--text-muted)] outline-none transition-all duration-150',
            'disabled:cursor-not-allowed disabled:opacity-40',
            mono && 'font-mono',
            leftIcon !== undefined && 'pl-9',
            hasError
              ? 'border-[var(--danger)] focus:border-[var(--danger)] focus:shadow-glow-danger'
              : 'border-[var(--border-subtle)] focus:border-[var(--accent-solid)] focus:shadow-glow',
            className
          )}
          {...rest}
        />
      </div>
      {hasError && (
        <p id={errorId} role="alert" className="mt-1 break-words text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  )
})
