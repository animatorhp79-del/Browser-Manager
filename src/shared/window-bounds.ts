// Kích thước/vị trí cửa sổ chính lưu trong settings key 'window.bounds' (S17).
// Hàm thuần, không phụ thuộc Electron — main dùng với screen.getAllDisplays(),
// script kiểm tra tạm gọi trực tiếp được.

export interface WindowBounds {
  x: number
  y: number
  width: number
  height: number
  isMaximized: boolean
}

export interface DisplayWorkArea {
  x: number
  y: number
  width: number
  height: number
}

export const WINDOW_MIN_WIDTH = 960
export const WINDOW_MIN_HEIGHT = 600
export const WINDOW_DEFAULT_WIDTH = 1280
export const WINDOW_DEFAULT_HEIGHT = 800

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/**
 * Kiểm tra giá trị đọc từ DB (người dùng có thể sửa tay thành chuỗi rác):
 * phải là object, x/y/width/height là số hữu hạn, width ≥ 960, height ≥ 600.
 * Hỏng bất kỳ điều kiện nào → null, main dùng kích thước mặc định.
 * isMaximized thiếu/sai kiểu coi như false (không làm hỏng cả bounds).
 */
export function parseWindowBounds(raw: unknown): WindowBounds | null {
  if (typeof raw !== 'object' || raw === null) return null
  const record = raw as Record<string, unknown>
  const { x, y, width, height } = record
  if (!isFiniteNumber(x) || !isFiniteNumber(y)) return null
  if (!isFiniteNumber(width) || !isFiniteNumber(height)) return null
  if (width < WINDOW_MIN_WIDTH || height < WINDOW_MIN_HEIGHT) return null
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
    isMaximized: record.isMaximized === true
  }
}

/**
 * Cửa sổ còn nhìn thấy được trên ít nhất một màn hình không: phần giao với
 * workArea của một màn hình phải đủ lớn để người dùng nắm được cửa sổ
 * (≥ 160×80). Nằm ngoài mọi màn hình (vd x=99999, hoặc màn hình phụ đã tháo)
 * → false, main căn giữa màn hình chính.
 */
export function isVisibleOnAnyDisplay(
  bounds: WindowBounds,
  workAreas: readonly DisplayWorkArea[]
): boolean {
  return workAreas.some((area) => {
    const overlapWidth =
      Math.min(bounds.x + bounds.width, area.x + area.width) - Math.max(bounds.x, area.x)
    const overlapHeight =
      Math.min(bounds.y + bounds.height, area.y + area.height) - Math.max(bounds.y, area.y)
    return overlapWidth >= 160 && overlapHeight >= 80
  })
}

/** Căn giữa bounds trong workArea, giữ nguyên kích thước (kẹp không vượt workArea). */
export function centerInWorkArea(bounds: WindowBounds, area: DisplayWorkArea): WindowBounds {
  const width = Math.min(bounds.width, Math.max(area.width, WINDOW_MIN_WIDTH))
  const height = Math.min(bounds.height, Math.max(area.height, WINDOW_MIN_HEIGHT))
  return {
    ...bounds,
    width,
    height,
    x: Math.round(area.x + (area.width - width) / 2),
    y: Math.round(area.y + (area.height - height) / 2)
  }
}
