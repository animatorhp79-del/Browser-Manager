import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { FOCUS_RING } from './focusRing'
import { Spinner } from './Spinner'

export type ButtonVariant = 'primary' | 'app' | 'native' | 'ghost' | 'danger' | 'link'
export type ButtonSize = 'sm' | 'md'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  leftIcon?: ReactNode
  loading?: boolean
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-[var(--accent-from)] to-[var(--accent-to)] text-white shadow-glow hover:opacity-90 disabled:shadow-none',
  // Nút Mở: màu trơn cùng tông với nhãn "App" / "Trình duyệt gốc" trên thẻ (S21).
  app: 'bg-[var(--accent-fill)] text-white hover:opacity-90',
  native: 'bg-[var(--info-fill)] text-white hover:opacity-90',
  ghost:
    'border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]',
  danger: 'bg-[var(--danger-soft)] text-[var(--danger)] hover:bg-[color-mix(in_srgb,var(--danger)_25%,transparent)]',
  link: 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
}

const SIZES: Record<ButtonSize, string> = {
  sm: 'gap-1.5 px-3 py-1.5 text-sm',
  md: 'gap-2 px-4 py-2 text-base'
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', leftIcon, loading = false, disabled, onClick, className, children, type = 'button', ...rest },
  ref
) {
  const isDisabled = disabled === true || loading
  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      onClick={(e) => {
        // Loading: chặn gọi onClick lần 2 dù bấm liên tục (disabled đã chặn,
        // guard này phòng trường hợp click lọt qua trước khi re-render).
        if (loading) {
          e.preventDefault()
          return
        }
        onClick?.(e)
      }}
      className={cn(
        'inline-flex items-center justify-center rounded-md font-medium transition-all duration-150',
        FOCUS_RING,
        'disabled:cursor-not-allowed disabled:opacity-40',
        variant === 'link' ? 'gap-1.5 px-1 py-1 text-sm' : SIZES[size],
        VARIANTS[variant],
        className
      )}
      {...rest}
    >
      {loading ? <Spinner size="sm" /> : leftIcon}
      {children}
    </button>
  )
})
