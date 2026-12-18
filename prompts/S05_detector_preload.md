# S05 — Browser detector + preload API + window controls

```
LÁT S05: Phát hiện trình duyệt, dựng toàn bộ bề mặt window.api (stub cho phần chưa làm), điều khiển cửa sổ.

Đọc: SPEC.md mục 6.1, 6.7. REVIEW.md B1, B9, C10. src/shared/ipc.ts, errors.ts (S03).

Việc cần làm:
1. src/main/services/browser-detector.ts:
   - BROWSER_PATHS như SPEC 6.1, expand biến môi trường (%ProgramFiles%, %ProgramFiles(x86)%, %LOCALAPPDATA%) bằng process.env, bỏ qua biến không tồn tại.
   - Fallback registry: chạy `reg query "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\<exe>" /ve` và cả HKCU, parse giá trị (REG_SZ), timeout 3s.
   - Version: đọc thư mục con dạng số phiên bản cạnh exe (Application\<x.y.z.w>\) — KHÔNG chạy `chrome.exe --version` (trên Windows nó mở cửa sổ). Không lấy được thì null.
   - detectBrowsers(): Promise<BrowserInfo[]> → ghi DB qua browsers.repo, trả list.
   - Nếu process.platform !== 'win32' → trả tất cả installed=false, không crash.
2. src/main/ipc/index.ts: registerIpc(win) đăng ký TẤT CẢ channel trong IPC bằng wrapHandler.
   - browsers:detect, browsers:list → thật. Sau detect, gửi event browsers:updated.
   - window:minimize / toggleMaximize / close / isMaximized → thật. Lắng nghe win 'maximize'/'unmaximize' → event window:maximized-changed.
   - app:getVersion → app.getVersion(); app:openDataFolder → shell.openPath(userData).
   - app:getSettings / setSettings → settings.repo.
   - profiles:*, proxies:* → tạm throw AppError('UNKNOWN', {err:'Chưa triển khai'}) (sẽ làm ở S09, S11).
3. src/preload/index.ts: contextBridge.exposeInMainWorld('api', api) với api đúng interface Api:
   - Hàm invoke<T>(channel, ...args) gọi ipcRenderer.invoke, nếu ok=false → throw object { code, params } (dạng AppErrorLike có name='AppError').
   - on(channel, handler) chỉ cho phép channel trong EVENTS (whitelist), trả hàm unsubscribe.
4. src/renderer/src/env.d.ts: declare global { interface Window { api: Api } }.
5. Gọi detectBrowsers() khi app khởi động (sau migrate), trước khi tạo cửa sổ hoặc song song — không chặn hiển thị quá 1s.
6. App.tsx tạm: hiển thị JSON kết quả window.api.browsers.list() + nút "Kiểm tra lại" gọi detect + 3 nút min/max/close để test.

Kiểm tra:
- Máy có Chrome/Edge → installed=true, exePath đúng; Cốc Cốc chưa cài → false.
- Nút min/max/close hoạt động.
- Gọi window.api.profiles.list() trong DevTools → lỗi có code 'UNKNOWN' (đúng dạng).
- typecheck + build pass.

Kết thúc: PROGRESS.md (ghi kết quả detect trên máy test), commit "feat(S05): browser detector, preload api, window controls".
```
