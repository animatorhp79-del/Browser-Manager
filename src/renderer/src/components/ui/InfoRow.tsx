import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface InfoRowProps {
  icon?: ReactNode
  label: ReactNode
  value: ReactNode
  /** Giá trị mono (đường dẫn, PID, IP...) — cho phép bôi đen copy. */
  mono?: boolean
  className?: string
}

/** Dòng thông tin nhãn–giá trị (UI_SPEC 5.18). Bọc nhiều dòng bằng
 *  `space-y-3 rounded-xl bg-[var(--bg-surface)] p-3` ở component cha. */
export function InfoRow({
  icon,
  label,
  value,
  mono = false,
  className
}: InfoRowProps): React.JSX.Element {
  return (
    <div className={cn('flex items-center gap-3 text-base', className)}>
      {icon !== undefined && <span className="shrink-0 text-[var(--text-muted)]">{icon}</span>}
      <span className="w-24 shrink-0 text-[var(--text-muted)]">{label}</span>
      <span
        title={typeof value === 'string' ? value : undefined}
        className={cn('min-w-0 flex-1 truncate font-medium', mono && 'select-text font-mono')}
      >
        {value}
      </span>
    </div>
  )
}
