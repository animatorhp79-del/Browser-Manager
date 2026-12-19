// Ngăn xếp modal chồng nhau (S06): Esc/backdrop chỉ đóng modal trên cùng,
// khoá scroll body bằng bộ đếm, z-index tăng theo thứ tự mở.

interface ModalEntry {
  id: string
  zIndex: number
  /** Phần tử nhận lại focus khi modal đóng. */
  restoreTo: HTMLElement | null
}

const BASE_Z_INDEX = 50
const stack: ModalEntry[] = []
let scrollLockCount = 0
let previousBodyOverflow: string | null = null

/** Đăng ký modal vừa mở, trả z-index của nó (luôn cao hơn modal đang trên cùng). */
export function registerModal(id: string, restoreTo: HTMLElement | null): number {
  const top = stack[stack.length - 1]
  const zIndex = top === undefined ? BASE_Z_INDEX : top.zIndex + 1
  stack.push({ id, zIndex, restoreTo })
  acquireScrollLock()
  return zIndex
}

/**
 * Gỡ modal, trả phần tử cần focus lại — null nếu còn modal khác đè lên.
 * Khi modal dưới đóng trước/cùng lúc, modal trên kế thừa nơi trả focus vì
 * nút đã mở nó (nằm trong modal dưới) sắp biến mất.
 */
export function unregisterModal(id: string, dialog: HTMLElement | null): HTMLElement | null {
  const index = stack.findIndex((entry) => entry.id === id)
  if (index < 0) return null
  const [removed] = stack.splice(index, 1)
  releaseScrollLock()
  if (index === stack.length) return removed.restoreTo
  const above = stack[index]
  if (above.restoreTo === null || dialog?.contains(above.restoreTo) === true) {
    above.restoreTo = removed.restoreTo
  }
  return null
}

/** Có modal/confirm nào đang thật sự hiển thị không (phím tắt toàn cục dùng). */
export function hasOpenModal(): boolean {
  return stack.length > 0
}

export function isTopModal(id: string): boolean {
  return stack.length > 0 && stack[stack.length - 1].id === id
}

function acquireScrollLock(): void {
  scrollLockCount += 1
  if (scrollLockCount === 1) {
    previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
}

function releaseScrollLock(): void {
  scrollLockCount = Math.max(0, scrollLockCount - 1)
  if (scrollLockCount === 0) {
    document.body.style.overflow = previousBodyOverflow ?? ''
    previousBodyOverflow = null
  }
}
