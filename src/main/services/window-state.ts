import { screen } from 'electron'
import {
  centerInWorkArea,
  isVisibleOnAnyDisplay,
  parseWindowBounds,
  WINDOW_DEFAULT_HEIGHT,
  WINDOW_DEFAULT_WIDTH,
  type WindowBounds
} from '@shared/window-bounds'
import * as settingsRepo from '../db/repos/settings.repo'
import * as log from '../utils/log'

const WINDOW_BOUNDS_KEY = 'window.bounds'

export interface RestoredWindowState {
  x?: number
  y?: number
  width: number
  height: number
  isMaximized: boolean
}

/**
 * Đọc window.bounds từ DB để khôi phục cửa sổ (S17):
 * - chưa có / hỏng (chuỗi rác, số không hữu hạn, nhỏ hơn min) → mặc định 1280×800,
 *   không đặt x/y để Electron tự căn giữa;
 * - vị trí nằm ngoài mọi màn hình hiện tại → giữ kích thước, căn giữa màn hình chính;
 * - DB chưa mở được → mặc định (không ném lỗi, cửa sổ vẫn phải mở).
 */
export function loadWindowState(): RestoredWindowState {
  const fallback: RestoredWindowState = {
    width: WINDOW_DEFAULT_WIDTH,
    height: WINDOW_DEFAULT_HEIGHT,
    isMaximized: false
  }
  let bounds: WindowBounds | null
  try {
    bounds = parseWindowBounds(settingsRepo.get<unknown>(WINDOW_BOUNDS_KEY, null))
  } catch (err) {
    log.warn('[window] Không đọc được window.bounds, dùng mặc định:', err)
    return fallback
  }
  if (bounds === null) return fallback

  const displays = screen.getAllDisplays()
  const workAreas = displays.map((display) => display.workArea)
  if (!isVisibleOnAnyDisplay(bounds, workAreas)) {
    log.info('[window] Vị trí cửa sổ đã lưu nằm ngoài mọi màn hình, căn giữa lại.')
    bounds = centerInWorkArea(bounds, screen.getPrimaryDisplay().workArea)
  }
  return bounds
}

// DB hỏng/khoá thì resize/move vẫn bắn liên tục: chỉ log lần đầu, không spam log.
let saveWarned = false

/** Lưu bounds (getNormalBounds + isMaximized) vào settings; lỗi chỉ log, không sập app. */
export function saveWindowState(bounds: WindowBounds): void {
  try {
    settingsRepo.set(WINDOW_BOUNDS_KEY, bounds)
  } catch (err) {
    if (!saveWarned) {
      saveWarned = true
      log.warn('[window] Không lưu được window.bounds:', err)
    }
  }
}
