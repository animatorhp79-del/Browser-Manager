import type { ProxyType } from '@shared/types'
import { cn } from '../../lib/cn'

export interface ProxyBadgeProps {
  type: ProxyType
  className?: string
}

// Màu theo loại proxy (UI_SPEC 5.11) — palette Tailwind, không hex.
const PROXY_BADGE_COLORS: Record<ProxyType, string> = {
  http: 'text-blue-400 bg-blue-400/15',
  https: 'text-purple-400 bg-purple-400/15',
  socks4: 'text-amber-400 bg-amber-400/15',
  socks5: 'text-emerald-400 bg-emerald-400/15'
}

export function ProxyBadge({ type, className }: ProxyBadgeProps): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] font-semibold uppercase',
        PROXY_BADGE_COLORS[type],
        className
      )}
    >
      {type}
    </span>
  )
}
