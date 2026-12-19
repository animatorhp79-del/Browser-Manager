// Tiện ích file dùng chung cho main (AGENTS 4b.5).

export function errorCode(err: unknown): string | undefined {
  return err instanceof Error && 'code' in err ? String(err.code) : undefined
}

/** Lỗi do file/thư mục đang bị khoá hoặc thiếu quyền (trên Windows hai trường hợp này lẫn mã nhau). */
export function isPermissionError(err: unknown): boolean {
  const code = errorCode(err)
  // ENOTEMPTY: có tiến trình vừa ghi thêm file vào thư mục đang xoá.
  return code === 'EPERM' || code === 'EACCES' || code === 'EBUSY' || code === 'ENOTEMPTY'
}

/** Chạy fn; lỗi khoá file/thiếu quyền → thử lại tối đa 3 lần cách delayMs, vẫn lỗi thì ném lỗi gốc. */
export async function retryOnLocked<T>(fn: () => T, delayMs: number): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return fn()
    } catch (err) {
      if (!isPermissionError(err) || attempt >= 3) throw err
      await new Promise((resolve) => setTimeout(resolve, delayMs))
    }
  }
}
