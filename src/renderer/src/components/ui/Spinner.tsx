import { Loader2 } from 'lucide-react'
import { cn } from '../../lib/cn'
import { STRINGS } from '../../lib/strings'

export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const SIZES = { sm: 'h-3.5 w-3.5', md: 'h-4 w-4', lg: 'h-6 w-6' } as const

export function Spinner({ size = 'md', className }: SpinnerProps): React.JSX.Element {
  return (
    <Loader2
      role="status"
      aria-label={STRINGS.ui.loading}
      className={cn('animate-spin', SIZES[size], className)}
    />
  )
}
