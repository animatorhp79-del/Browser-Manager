import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RotateCw } from 'lucide-react'
import { STRINGS } from '../lib/strings'
import { Button } from './ui/Button'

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

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Ghi log không được ném lỗi tiếp: api có thể chưa sẵn sàng hoặc IPC hỏng
    // thì màn hình lỗi + nút Tải lại vẫn phải hiện.
    try {
      void window.api.app
        .logRendererError({
          message: error.message || String(error),
          stack: error.stack,
          componentStack: info.componentStack ?? undefined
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
      <div className="flex h-screen flex-col items-center justify-center bg-[var(--bg-base)] px-8 text-center font-sans text-base text-[var(--text-primary)]">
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
