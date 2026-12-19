import { cn } from '../../lib/cn'

export interface SkeletonProps {
  className?: string
}

/** Khung chờ tải — kích thước do className của cha quyết định. */
export function Skeleton({ className }: SkeletonProps): React.JSX.Element {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-md bg-[var(--bg-surface)]', className)}
    />
  )
}
