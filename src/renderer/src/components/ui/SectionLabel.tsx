import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface SectionLabelProps {
  className?: string
  children: ReactNode
}

/** Nhãn mục trong sidebar/panel (UI_SPEC 5.16). */
export function SectionLabel({ className, children }: SectionLabelProps): React.JSX.Element {
  return (
    <div
      className={cn(
        'px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]',
        className
      )}
    >
      {children}
    </div>
  )
}
