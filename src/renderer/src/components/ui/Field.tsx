import { useId, type ReactNode } from 'react'
import { FieldIdContext } from './fieldContext'

export interface FieldProps {
  label: ReactNode
  required?: boolean
  /** Mặc định tự nối với Input/Textarea/Select bên trong; chỉ truyền khi control tự đặt id. */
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
  const autoId = useId()
  const controlId = htmlFor ?? autoId
  return (
    <div className={className}>
      <label
        htmlFor={controlId}
        className="mb-2 block text-sm font-medium text-[var(--text-secondary)]"
      >
        {label}
        {required && (
          <span aria-hidden="true" className="ml-1 text-[var(--danger)]">
            *
          </span>
        )}
      </label>
      <FieldIdContext.Provider value={controlId}>{children}</FieldIdContext.Provider>
      {hint !== undefined && (
        <p className="mt-1 text-sm text-[var(--text-muted)]">{hint}</p>
      )}
    </div>
  )
}
