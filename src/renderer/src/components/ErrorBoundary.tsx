import { Component, type CSSProperties, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, Minus, RotateCw, X } from 'lucide-react'
import { RENDERER_ERROR_MESSAGE_MAX, RENDERER_ERROR_STACK_MAX } from '@shared/validation'
import { STRINGS } from '../lib/strings'
import { Button } from './ui/Button'
import { IconButton } from './ui/IconButton'

interface ErrorBoundaryState {
  hasError: boolean
}

/**
 * Ranh giới lỗi toàn app (S18): lỗi render ở bất kỳ component nào cũng hiện
 * màn hình "Đã xảy ra lỗi" + nút Tải lại thay vì màn hình trắng, đồng thời
 * ghi log qua IPC app:logRendererError (main validate + che secret).
 * Phải là class component — React chưa có hook tương đương componentDidCatch.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  // unknown: code có thể throw bất kỳ giá trị nào, không chỉ Error.
  componentDidCatch(error: unknown, info: ErrorInfo): void {
    // Ghi log không được ném lỗi tiếp: api có thể chưa sẵn sàng hoặc IPC hỏng
    // thì màn hình lỗi + nút Tải lại vẫn phải hiện.
    try {
      void window.api.app
        .logRendererError({
          // Cắt ngắn ở đây: main từ chối báo cáo quá dài, không cắt là mất luôn log.
          message: ((error instanceof Error && error.message) || String(error) || 'Error').slice(
            0,
            RENDERER_ERROR_MESSAGE_MAX
          ),
          stack:
            error instanceof Error ? error.stack?.slice(0, RENDERER_ERROR_STACK_MAX) : undefined,
          componentStack: info.componentStack?.slice(0, RENDERER_ERROR_STACK_MAX)
        })
        .catch(() => undefined)
    } catch {
      // Bỏ qua: không còn đường nào khác để báo lỗi ghi log.
    }
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children
    const s = STRINGS.errorBoundary
    return (
      <div className="relative flex h-screen flex-col items-center justify-center bg-[var(--bg-base)] px-8 text-center font-sans text-base text-[var(--text-primary)]">
        {/* Cửa sổ không viền: TitleBar đã mất cùng App nên phải có chỗ kéo + nút đóng riêng.
            Không dùng lại TitleBar vì chính nó có thể là nơi gây lỗi. */}
        <div
          style={{ WebkitAppRegion: 'drag' } as CSSProperties}
          className="absolute inset-x-0 top-0 flex h-10 items-center justify-end gap-1 px-1"
        >
          <div
            style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
            className="flex items-center gap-1"
          >
            <IconButton
              label={STRINGS.app.minimize}
              onClick={() => void window.api.window.minimize()}
            >
              <Minus className="h-4 w-4" />
            </IconButton>
            <IconButton
              label={STRINGS.app.close}
              variant="danger"
              onClick={() => void window.api.window.close()}
            >
              <X className="h-4 w-4" />
            </IconButton>
          </div>
        </div>
        <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-xl bg-[var(--danger-soft)] text-[var(--danger)]">
          <AlertTriangle className="h-10 w-10" />
        </div>
        <h1 role="alert" className="text-xl font-semibold tracking-[-0.01em]">
          {s.title}
        </h1>
        <p className="mt-2 max-w-sm text-[var(--text-muted)]">{s.description}</p>
        <Button
          className="mt-6"
          leftIcon={<RotateCw className="h-4 w-4" />}
          onClick={() => window.location.reload()}
        >
          {s.reload}
        </Button>
      </div>
    )
  }
}
