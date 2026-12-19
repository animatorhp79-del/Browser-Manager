import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { STRINGS } from '../../lib/strings'
import { IconButton } from './IconButton'
import { isTopModal, registerModal, unregisterModal } from './modal-stack'

export interface ModalProps {
  open: boolean
  onClose: () => void
  width?: number
  title: ReactNode
  subtitle?: ReactNode
  footer?: ReactNode
  /** Mặc định true: bấm backdrop đóng modal (chỉ modal trên cùng). */
  closeOnBackdrop?: boolean
  showCloseButton?: boolean
  'data-testid'?: string
  children: ReactNode
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function focusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.tabIndex >= 0 && (el.offsetParent !== null || el === document.activeElement)
  )
}

/** Modal cơ sở (UI_SPEC 5.8 + 7.2), hỗ trợ chồng nhau qua modal-stack. */
export function Modal({
  open,
  onClose,
  width = 480,
  title,
  subtitle,
  footer,
  closeOnBackdrop = true,
  showCloseButton = true,
  children,
  ...rest
}: ModalProps): React.JSX.Element {
  const modalId = useId()
  const titleId = useId()
  const subtitleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const backdropRef = useRef<HTMLDivElement>(null)
  const pressedBackdropRef = useRef(false)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  // Layout effect: đặt z-index trước khi vẽ để modal trên không nháy dưới modal cũ.
  useLayoutEffect(() => {
    if (!open) return
    const backdrop = backdropRef.current
    const dialog = dialogRef.current
    const zIndex = registerModal(
      modalId,
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    )
    if (backdrop !== null) backdrop.style.zIndex = String(zIndex)
    if (dialog !== null) dialog.style.pointerEvents = ''

    // Focus phần tử đánh dấu data-autofocus; không có thì phần tử đầu tiên trong
    // nội dung (bỏ qua nút đóng ở header),
    // không có thì focus nút đóng, cuối cùng focus chính dialog.
    const frame = requestAnimationFrame(() => {
      if (dialog === null || dialog.contains(document.activeElement)) return
      const focusables = focusableElements(dialog)
      const firstContent =
        focusables.find((el) => el.dataset.autofocus !== undefined) ??
        focusables.find((el) => el.dataset.modalClose === undefined)
      ;(firstContent ?? focusables[0] ?? dialog).focus()
    })

    const onKeyDown = (event: KeyboardEvent): void => {
      // isComposing: bộ gõ tiếng Việt đang ghép chữ, Esc là để huỷ ghép chứ không đóng modal.
      if (!isTopModal(modalId) || event.isComposing) return
      if (event.key === 'Escape') {
        event.preventDefault()
        if (event.repeat) return // giữ phím Esc không đóng luôn modal bên dưới
        onCloseRef.current()
        return
      }
      if (event.key === 'Tab') {
        if (dialog === null) return
        const focusables = focusableElements(dialog)
        if (focusables.length === 0) {
          event.preventDefault()
          dialog.focus()
          return
        }
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        const active = document.activeElement
        if (event.shiftKey && (active === first || !dialog.contains(active))) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKeyDown, true)

    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKeyDown, true)
      const restoreTo = unregisterModal(modalId, dialog)
      // Trong lúc chạy hiệu ứng đóng, nút vẫn còn trên màn hình: chặn bấm đúp "Lưu" gọi 2 lần.
      if (dialog !== null) dialog.style.pointerEvents = 'none'
      if (restoreTo !== null && document.contains(restoreTo)) restoreTo.focus()
      const active = document.activeElement
      if (active instanceof HTMLElement && dialog?.contains(active) === true) active.blur()
    }
  }, [open, modalId])

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="backdrop"
          ref={backdropRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          // Đóng ở click (không phải mousedown) và chỉ khi cả nhấn lẫn thả đều trên nền:
          // bôi đen chữ trong ô nhập rồi thả chuột ra ngoài không làm mất form.
          onMouseDown={(event) => {
            pressedBackdropRef.current = event.target === event.currentTarget
            if (pressedBackdropRef.current) event.preventDefault() // giữ focus trong modal
          }}
          onClick={(event) => {
            const pressed = pressedBackdropRef.current
            pressedBackdropRef.current = false
            if (
              closeOnBackdrop &&
              pressed &&
              event.target === event.currentTarget &&
              isTopModal(modalId)
            ) {
              onClose()
            }
          }}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={subtitle !== undefined ? subtitleId : undefined}
            data-testid={rest['data-testid']}
            tabIndex={-1}
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            style={{ width, maxWidth: '100%' }}
            className="max-h-[90vh] overflow-y-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-5 shadow-lg outline-none"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="break-words text-lg font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
                >
                  {title}
                </h2>
                {subtitle !== undefined && (
                  <p id={subtitleId} className="mt-0.5 text-base text-[var(--text-muted)]">
                    {subtitle}
                  </p>
                )}
              </div>
              {showCloseButton && (
                <IconButton
                  label={STRINGS.ui.close}
                  size="sm"
                  data-modal-close="true"
                  onClick={onClose}
                  className="shrink-0 text-[var(--text-muted)]"
                >
                  <X className="h-4 w-4" />
                </IconButton>
              )}
            </div>
            <div className="mt-4">{children}</div>
            {footer !== undefined && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}
