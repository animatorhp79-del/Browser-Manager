import { forwardRef, useId, useState, type TextareaHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'
import { useFieldId } from './fieldContext'

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: string
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { error, className, id, maxLength, value, defaultValue, onChange, rows = 3, ...rest },
  ref
) {
  const autoId = useId()
  const fieldId = useFieldId()
  const textareaId = id ?? fieldId ?? autoId
  const errorId = `${textareaId}-error`
  const hasError = error !== undefined && error !== ''
  const [uncontrolledLength, setUncontrolledLength] = useState(
    () => String(defaultValue ?? '').length
  )
  const length = value !== undefined ? String(value).length : uncontrolledLength
  return (
    <div className="w-full">
      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        maxLength={maxLength}
        value={value}
        defaultValue={defaultValue}
        aria-invalid={hasError || undefined}
        aria-describedby={hasError ? errorId : undefined}
        onChange={(e) => {
          setUncontrolledLength(e.target.value.length)
          onChange?.(e)
        }}
        className={cn(
          'w-full resize-none rounded-md border bg-[var(--bg-surface)] px-3 py-2 text-base text-[var(--text-primary)]',
          'placeholder:text-[var(--text-muted)] outline-none transition-all duration-150',
          'disabled:cursor-not-allowed disabled:opacity-40',
          hasError
            ? 'border-[var(--danger)] focus:border-[var(--danger)] focus:shadow-glow-danger'
            : 'border-[var(--border-subtle)] focus:border-[var(--accent-solid)] focus:shadow-glow',
          className
        )}
        {...rest}
      />
      {hasError && (
        <p id={errorId} role="alert" className="mt-1 break-words text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
      {maxLength !== undefined && (
        <div className="mt-1 text-right text-xs font-semibold text-[var(--text-muted)]">
          {length}/{maxLength}
        </div>
      )}
    </div>
  )
})
