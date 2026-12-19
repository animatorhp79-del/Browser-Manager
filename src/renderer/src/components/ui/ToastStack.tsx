import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { STRINGS } from '../../lib/strings'
import { useToastStore, type Toast, type ToastType } from '../../stores/useToastStore'
import { IconButton } from './IconButton'

const TYPE_STYLE: Record<ToastType, { badge: string; bar: string; icon: React.ReactNode }> = {
  success: {
    badge: 'bg-[var(--success-soft)] text-[var(--success)]',
    bar: 'bg-[var(--success)]',
    icon: <CheckCircle2 className="h-5 w-5" />
  },
  info: {
    badge: 'bg-[var(--info-soft)] text-[var(--info)]',
    bar: 'bg-[var(--info)]',
    icon: <Info className="h-5 w-5" />
  },
  warning: {
    badge: 'bg-[var(--warning-soft)] text-[var(--warning)]',
    bar: 'bg-[var(--warning)]',
    icon: <AlertTriangle className="h-5 w-5" />
  },
  error: {
    badge: 'bg-[var(--danger-soft)] text-[var(--danger)]',
    bar: 'bg-[var(--danger)]',
    icon: <XCircle className="h-5 w-5" />
  }
}

function ToastItem({ toast }: { toast: Toast }): React.JSX.Element {
  const dismiss = useToastStore((state) => state.dismiss)
  const pause = useToastStore((state) => state.pause)
  const resume = useToastStore((state) => state.resume)
  const [hovered, setHovered] = useState(false)
  const style = TYPE_STYLE[toast.type]
  const isError = toast.type === 'error'

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 40, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 40, scale: 0.96 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? undefined : 'polite'}
      data-toast-type={toast.type}
      onMouseEnter={() => {
        setHovered(true)
        pause(toast.id)
      }}
      onMouseLeave={() => {
        setHovered(false)
        resume(toast.id)
      }}
      className="pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-lg border border-[var(--border-default)] bg-[var(--bg-elevated)] p-3 shadow-lg"
    >
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${style.badge}`}
      >
        {style.icon}
      </div>
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="select-text break-words text-base font-medium text-[var(--text-primary)]">
          {toast.title}
        </div>
        {toast.message !== undefined && (
          <div className="mt-0.5 select-text break-words text-sm text-[var(--text-muted)]">
            {toast.message}
          </div>
        )}
      </div>
      <IconButton
        label={STRINGS.toast.close}
        size="sm"
        onClick={() => dismiss(toast.id)}
        className="shrink-0 text-[var(--text-muted)]"
      >
        <X className="h-4 w-4" />
      </IconButton>
      {toast.duration !== null && (
        <div
          aria-hidden="true"
          data-toast-progress="true"
          className={`absolute bottom-0 left-0 h-0.5 w-full origin-left motion-reduce:hidden ${style.bar}`}
          style={{
            animation: `toast-progress ${toast.duration}ms linear forwards`,
            animationPlayState: hovered ? 'paused' : 'running'
          }}
        />
      )}
    </motion.div>
  )
}

/** Stack toast góc dưới phải (UI_SPEC 5.12 + 7.3, SPEC 4.9).
 *  z-60 chứ không z-40: phải nổi trên modal, nếu không lỗi khi lưu form bị lớp mờ che (REVIEW B14). */
export function ToastStack(): React.JSX.Element {
  const toasts = useToastStore((state) => state.toasts)
  return (
    <div className="pointer-events-none fixed bottom-12 right-4 z-60 flex w-[380px] max-w-[calc(100vw-2rem)] flex-col gap-2">
      <AnimatePresence>
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} />
        ))}
      </AnimatePresence>
    </div>
  )
}
