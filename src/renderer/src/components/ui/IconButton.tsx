import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'
import { FOCUS_RING } from './focusRing'

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'title'> {
  /** Bắt buộc: dùng cho cả title (tooltip) và aria-label. */
  label: string
  variant?: 'default' | 'danger'
  size?: 'sm' | 'md'
  'data-modal-close'?: string
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, variant = 'default', size = 'md', className, type = 'button', ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      title={label}
      aria-label={label}
      className={cn(
        'flex items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors duration-150',
        FOCUS_RING,
        size === 'sm' ? 'h-7 w-7' : 'h-8 w-8',
        variant === 'danger'
          ? 'hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]'
          : 'hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
        'disabled:cursor-not-allowed disabled:opacity-40',
        className
      )}
      {...rest}
    />
  )
})
