import { cn } from '../../lib/cn'
import { STRINGS } from '../../lib/strings'

export interface StatusDotProps {
  running: boolean
  className?: string
}

/** Chấm trạng thái 12px cố định (UI_SPEC 5.10), pulse khi đang chạy. */
export function StatusDot({ running, className }: StatusDotProps): React.JSX.Element {
  const label = running ? STRINGS.ui.statusRunning : STRINGS.ui.statusStopped
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn('relative flex h-3 w-3 shrink-0', className)}
    >
      {running && (
        <span
          aria-hidden="true"
          className="absolute inline-flex h-full w-full rounded-full bg-[var(--success)] opacity-60"
          style={{ animation: 'ping-slow 1.5s cubic-bezier(0,0,0.2,1) infinite' }}
        />
      )}
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-flex h-3 w-3 rounded-full',
          running ? 'bg-[var(--success)]' : 'bg-[var(--text-muted)]'
        )}
      />
    </span>
  )
}
