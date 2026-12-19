import type { ReactNode } from 'react'
import { AlertTriangle, Info } from 'lucide-react'
import { cn } from '../../lib/cn'

export type AlertBannerVariant = 'danger' | 'warning' | 'info'

export interface AlertBannerProps {
  variant?: AlertBannerVariant
  title: ReactNode
  description?: ReactNode
  icon?: ReactNode
  className?: string
}

const VARIANTS: Record<AlertBannerVariant, string> = {
  danger: 'bg-[var(--danger-soft)] text-[var(--danger)]',
  warning: 'bg-[var(--warning-soft)] text-[var(--warning)]',
  info: 'bg-[var(--info-soft)] text-[var(--info)]'
}

/** Băng cảnh báo trong modal/form (UI_SPEC 5.19). */
export function AlertBanner({
  variant = 'danger',
  title,
  description,
  icon,
  className
}: AlertBannerProps): React.JSX.Element {
  const defaultIcon =
    variant === 'info' ? <Info className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />
  return (
    <div
      role="alert"
      className={cn('flex items-start gap-2 rounded-md p-3 text-sm', VARIANTS[variant], className)}
    >
      <span className="mt-0.5 shrink-0">{icon ?? defaultIcon}</span>
      <div className="min-w-0">
        <div className="font-medium">{title}</div>
        {description !== undefined && <div className="mt-0.5 break-words opacity-80">{description}</div>}
      </div>
    </div>
  )
}
