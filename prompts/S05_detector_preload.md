# S05 — Browser detector + preload API + window controls

```
LÁT S05: Phát hiện trình duyệt, dựng toàn bộ bề mặt window.api (stub cho phần chưa làm), điều khiển cửa sổ.

Đọc: SPEC.md mục 6.1, 6.7. REVIEW.md B1, B9, C10. src/shared/ipc.ts, errors.ts (S03).

Việc cần làm:
1. src/main/services/browser-detector.ts:
   - BROWSER_PATHS như SPEC 6.1, expand biến môi trường (%ProgramFiles%, %ProgramFiles(x86)%, %LOCALAPPDATA%) bằng process.env, bỏ qua biến không tồn tại.
   - Fallback registry (REVIEW D9 — KHÔNG dùng reg.exe): một lần gọi PowerShell cho cả 3 exe, đọc HKLM rồi HKCU `SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\<exe>` giá trị mặc định qua `(Get-ItemProperty -LiteralPath $p -ErrorAction SilentlyContinue).'(default)'`, xuất `ConvertTo-Json`; đầu script có `[Console]::OutputEncoding=[Text.Encoding]::UTF8;`. Bỏ dấu nháy bao quanh giá trị, expand %VAR%, và CHỈ nhận nếu `fs.existsSync` đúng. Timeout 3s, `windowsHide: true`.
   - Version: đọc thư mục con dạng số phiên bản cạnh exe (Application\<x.y.z.w>\) — KHÔNG chạy `chrome.exe --version` (trên Windows nó mở cửa sổ). Khi đang cập nhật có thể có 2 thư mục phiên bản → lấy bản CAO NHẤT (so sánh từng số, không so chuỗi). Không lấy được thì null.
   - detectBrowsers(): Promise<BrowserInfo[]> → ghi DB qua browsers.repo, trả list.
   - Nếu process.platform !== 'win32' → trả tất cả installed=false, không crash.
2. src/main/ipc/index.ts: registerIpc(getWindow) đăng ký TẤT CẢ channel trong IPC bằng wrapHandler — gọi ĐÚNG 1 LẦN trong whenReady, không đặt trong createWindow (AGENTS 4b.8). Handler window:* lấy cửa sổ qua getWindow() và bỏ qua nếu null/destroyed. Mọi webContents.send phải kiểm !isDestroyed() (4b.7).
   - browsers:detect, browsers:list → thật. Sau detect, gửi event browsers:updated.
   - window:minimize / toggleMaximize / close / isMaximized → thật. Lắng nghe win 'maximize'/'unmaximize' → event window:maximized-changed.
   - app:getVersion → app.getVersion(); app:openDataFolder → shell.openPath(userData).
   - app:getSettings / setSettings → settings.repo. Thêm validateSettingsPatch(input: unknown) vào src/shared/validation.ts (chỉ nhận key đã biết; theme ∈ 'dark'|'light') — sai → VALIDATION_ERROR {field}.
   - profiles:*, proxies:* → tạm throw AppError('UNKNOWN', {err:'Chưa triển khai'}) (sẽ làm ở S09, S11).
3. src/preload/index.ts: contextBridge.exposeInMainWorld('api', api) với api đúng interface Api:
   - Hàm invoke<T>(channel, ...args) gọi ipcRenderer.invoke, nếu ok=false → throw object { code, params } (dạng AppErrorLike có name='AppError').
   - on(channel, handler) chỉ cho phép channel trong EVENTS (whitelist; channel lạ → throw), trả hàm unsubscribe gỡ ĐÚNG listener bọc ngoài. Listener bọc ngoài chỉ chuyển `payload` cho handler, KHÔNG chuyển `event` (IpcRendererEvent lộ sender).
   - ⚠ Bẫy contextBridge: Error ném qua contextBridge bị mất thuộc tính riêng (code, params). Vì vậy reject bằng OBJECT THƯỜNG `{ name:'AppError', code, params }`, không `new Error()`.
4. src/renderer/src/env.d.ts: declare global { interface Window { api: Api } }.
5. Gọi detectBrowsers() khi app khởi động (sau migrate), trước khi tạo cửa sổ hoặc song song — không chặn hiển thị quá 1s.
6. App.tsx tạm: hiển thị JSON kết quả window.api.browsers.list() + nút "Kiểm tra lại" gọi detect + 3 nút min/max/close để test.

Kiểm tra (chạy và ghi kết quả từng dòng vào bàn giao):
- Máy có Chrome/Edge → installed=true, exePath đúng; Cốc Cốc chưa cài → false.
- Lỗi: `await window.api.app.setSettings({ theme: 'blue' })` → reject { code:'VALIDATION_ERROR', params:{field:'theme'} }.
- Lỗi: `window.api.on('abc', () => {})` → bị từ chối (throw), không đăng ký.
- Lỗi: tạm đổi một đường dẫn trong BROWSER_PATHS thành sai → detector không crash, browser đó installed=false (nhớ trả lại).
- Gọi detect 2 lần liên tiếp nhanh → không lỗi, DB không trùng.
- Bấm close cửa sổ ngay khi app vừa mở (detect còn chạy) → không có lỗi "Object has been destroyed" trong log.
- Nút min/max/close hoạt động.
- Gọi window.api.profiles.list() trong DevTools → lỗi có code 'UNKNOWN' (đúng dạng).
- typecheck + build pass.

Kết thúc: PROGRESS.md (ghi kết quả detect trên máy test), commit "feat(S05): browser detector, preload api, window controls".
```
