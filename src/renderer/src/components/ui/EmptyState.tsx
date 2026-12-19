import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface EmptyStateProps {
  icon: ReactNode
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
}

/** Trạng thái trống (UI_SPEC 5.17): icon 40px trong khung 80px. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className
}: EmptyStateProps): React.JSX.Element {
  return (
    <div
      className={cn(
        'flex h-full flex-col items-center justify-center py-20 text-center',
        className
      )}
    >
      <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-[var(--text-muted)] opacity-60 [&>svg]:h-10 [&>svg]:w-10">
        {icon}
      </div>
      <h3 className="text-xl font-semibold tracking-[-0.01em] text-[var(--text-primary)]">{title}</h3>
      {description !== undefined && (
        <p className="mt-2 max-w-sm text-base text-[var(--text-muted)]">{description}</p>
      )}
      {action !== undefined && <div className="mt-6">{action}</div>}
    </div>
  )
}
