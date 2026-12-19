// Ngăn xếp modal chồng nhau (S06): Esc/backdrop chỉ đóng modal trên cùng,
// khoá scroll body bằng bộ đếm, z-index tăng theo thứ tự mở.

interface ModalEntry {
  id: string
  zIndex: number
}

const stack: ModalEntry[] = []
let seq = 0
let scrollLockCount = 0
let previousBodyOverflow: string | null = null

/** Đăng ký modal vừa mở, trả z-index của nó. */
export function registerModal(id: string): number {
  seq += 1
  const zIndex = 50 + seq * 10
  stack.push({ id, zIndex })
  acquireScrollLock()
  return zIndex
}

export function unregisterModal(id: string): void {
  const index = stack.findIndex((entry) => entry.id === id)
  if (index >= 0) {
    stack.splice(index, 1)
    releaseScrollLock()
  }
}

export function isTopModal(id: string): boolean {
  return stack.length > 0 && stack[stack.length - 1].id === id
}

export function modalDepth(): number {
  return stack.length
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
