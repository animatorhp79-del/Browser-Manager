# S03 — Shared types + AppError + IPC wrapper

```
LÁT S03: Định nghĩa hợp đồng dữ liệu dùng chung main ↔ preload ↔ renderer.

Đọc: SPEC.md mục 5 (data model), 6.2, 6.3, 6.6, 6.7 (IPC contract), 9 (error). REVIEW.md mục A2, A7 (D7), B9, C3, C10 và bảng "Error code bổ sung".

Việc cần làm:
1. src/shared/types.ts:
   - BrowserId = 'chrome' | 'edge' | 'coccoc'; ProxyType = 'http'|'https'|'socks4'|'socks5'
   - BrowserInfo { id, displayName, installed, exePath: string|null, version: string|null, lastCheckedAt: string|null }
   - Proxy (gửi sang renderer) { id, name, type, host, port, username: string|null, hasPassword: boolean, lastTest: { ok, ip, country, latencyMs, at } | null, createdAt, updatedAt }   ← KHÔNG có password
   - ProxyInput { name, type, host, port, username?: string|null, password?: string|null, clearPassword?: boolean }
   - Profile { id, name, browserId, proxyId: string|null, notes, userDataDir, incognitoDefault, blockLocationDefault, createdAt, updatedAt, lastLaunchedAt: string|null }
   - CreateProfileInput, UpdateProfileInput (Partial, không có userDataDir/browserId — đổi browser sau khi tạo là KHÔNG cho phép, ghi chú trong code)
   - ProfileFilter { browserId?, status?: 'running'|'closed', search? }
   - LaunchOptions { profileId, incognito, blockLocation }
   - ProxyTestResult { ok, ip?, country?, latencyMs?, error? }
   - ProfileStatus { profileId, running: boolean, pid: number|null }
   - AppSettings { theme: 'dark'|'light' }
2. src/shared/errors.ts:
   - type ErrorCode = union tất cả code ở SPEC §9 + REVIEW bổ sung.
   - class AppError extends Error { code; params?: Record<string,string|number> }
   - type IpcResult<T> = { ok: true; data: T } | { ok: false; error: { code: ErrorCode; params?: ... } }
3. src/shared/ipc.ts:
   - Hằng IPC = { browsers: { detect:'browsers:detect', list:'browsers:list' }, profiles: {...}, proxies: {...}, app: { openDataFolder, getVersion, getSettings, setSettings }, window: { minimize, toggleMaximize, close, isMaximized } }
   - Hằng EVENTS = { profileStatusChanged:'profile:status-changed', profileLaunched:'profile:launched', profileClosed:'profile:closed', browsersUpdated:'browsers:updated', windowMaximizedChanged:'window:maximized-changed' }
   - interface Api (đúng SPEC 6.7 nhưng: thêm window.*, app.getSettings/setSettings thay cho setTheme, profiles.statuses() trả Record<string, ProfileStatus>, on(channel, handler) chỉ nhận channel thuộc EVENTS — dùng generic type map EventPayloads).
4. src/main/ipc/wrap.ts: wrapHandler(fn) → bắt lỗi, AppError → {ok:false,error}, lỗi khác → code 'UNKNOWN' với params.err = message; log lỗi.
5. src/shared/validation.ts: validateProfileInput, validateProxyInput (luật REVIEW C8) → throw AppError('VALIDATION_ERROR', {field}). Hàm thuần, không phụ thuộc Electron — dùng được ở cả 2 phía.
6. Cấu hình alias '@shared' cho cả main, preload, renderer trong electron.vite.config.ts + tsconfig.

Không làm: implement service, preload thật (S05).

Kiểm tra: typecheck + build pass; import thử @shared/types từ main và renderer.

Kết thúc: cập nhật PROGRESS.md, commit "feat(S03): shared types, errors, ipc contract".
```
