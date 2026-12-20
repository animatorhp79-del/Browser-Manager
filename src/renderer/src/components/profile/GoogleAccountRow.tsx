import { Mail } from 'lucide-react'
import type { BrowserId } from '@shared/types'
import { cn } from '../../lib/cn'
import { maskEmail } from '../../lib/email'
import { STRINGS } from '../../lib/strings'
import { useUIStore } from '../../stores/useUIStore'

export interface GoogleAccountRowProps {
  browserId: BrowserId
  /** undefined = chưa đọc xong; null = không đọc được; [] = không thấy tài khoản. */
  emails: string[] | null | undefined
}

/** Dòng Gmail trên thẻ profile (S22): email đầu tiên, +N nếu còn; rê chuột xem đủ. */
export function GoogleAccountRow({ browserId, emails }: GoogleAccountRowProps): React.JSX.Element {
  const hideEmails = useUIStore((state) => state.hideEmails)
  const shown = (emails ?? []).map((email) => (hideEmails ? maskEmail(email) : email))

  let text: string
  if (browserId !== 'chrome') text = STRINGS.account.unsupported(STRINGS.browserNames[browserId])
  else if (emails === undefined) text = STRINGS.account.loading
  else if (emails === null) text = STRINGS.account.unreadable
  else text = shown[0] ?? STRINGS.account.none

  return (
    <div
      data-testid="google-account"
      className={cn(
        'mt-3 flex items-center gap-2 text-sm',
        shown.length > 0 ? 'text-[var(--text-secondary)]' : 'text-[var(--text-muted)]'
      )}
    >
      <Mail className="h-3.5 w-3.5 shrink-0" />
      <span
        title={shown.length > 0 ? shown.join('\n') : text}
        className={cn('min-w-0 truncate', shown.length > 0 && !hideEmails && 'select-text')}
      >
        {text}
      </span>
      {shown.length > 1 && (
        <span className="shrink-0 text-[var(--text-muted)]" title={shown.join('\n')}>
          +{shown.length - 1}
        </span>
      )}
    </div>
  )
}
