import { useEffect, useRef } from 'react'
import { STRINGS } from '../../lib/strings'
import { useConfirmStore, type ActiveConfirm } from '../../stores/useConfirmStore'
import { Button } from './Button'
import { Modal } from './Modal'

export interface ConfirmDialogProps {
  open: boolean
  options: ActiveConfirm
  onResolve: (ok: boolean) => void
}

/**
 * Hộp xác nhận (REVIEW C1) trên Modal S06 nên chồng được lên modal khác:
 * Esc/backdrop chỉ đóng confirm (modal trên cùng) và resolve false.
 * danger=true → focus mặc định nút Huỷ, Enter ngay không xoá dữ liệu;
 * danger=false → focus nút xác nhận. Enter kích hoạt nút đang focus
 * (hành vi mặc định của <button>, không chặn phím).
 */
export function ConfirmDialog({
  open,
  options,
  onResolve
}: ConfirmDialogProps): React.JSX.Element {
  const danger = options.danger === true
  const cancelRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)

  // Chạy sau layout effect của Modal (component con) nên rAF này xếp sau
  // rAF focus của Modal và giành quyền focus về đúng nút mặc định.
  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => {
      ;(danger ? cancelRef.current : confirmRef.current)?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [open, danger])

  return (
    <Modal
      open={open}
      onClose={() => onResolve(false)}
      width={420}
      title={options.title}
      showCloseButton={false}
      data-testid="confirm-dialog"
      footer={
        <>
          <Button ref={cancelRef} variant="ghost" onClick={() => onResolve(false)}>
            {options.cancelText ?? STRINGS.confirm.cancel}
          </Button>
          <Button
            ref={confirmRef}
            variant={danger ? 'danger' : 'primary'}
            onClick={() => onResolve(true)}
          >
            {options.confirmText ?? STRINGS.confirm.defaultConfirm}
          </Button>
        </>
      }
    >
      {options.message !== undefined && (
        <p className="break-words text-base text-[var(--text-secondary)]">{options.message}</p>
      )}
    </Modal>
  )
}

/** Gắn 1 lần ở App. Không gỡ Modal khi đóng: gỡ ngay thì mất hiệu ứng đóng và
 *  cú bấm đúp lọt xuống nút phía sau. */
export function ConfirmHost(): React.JSX.Element | null {
  const current = useConfirmStore((state) => state.current)
  const open = useConfirmStore((state) => state.open)
  const resolveCurrent = useConfirmStore((state) => state.resolveCurrent)
  if (current === null) return null
  return (
    <ConfirmDialog key={current.id} open={open} options={current} onResolve={resolveCurrent} />
  )
}
