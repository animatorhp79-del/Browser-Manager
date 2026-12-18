# AGENTS.md — Luật bắt buộc cho mọi AI code dự án này

> File này dành cho AI coding agent (Muse AI, Claude, Codex, Cursor…). Đọc **toàn bộ** trước khi làm bất cứ gì.

## 1. Dự án là gì
App desktop **Windows** quản lý profile trình duyệt (Chrome / Edge / Cốc Cốc): mỗi profile có `user-data-dir` riêng, proxy riêng, ghi chú, mở ẩn danh, chặn vị trí, theo dõi trạng thái realtime. UI tiếng Việt.

## 2. Tài liệu & thứ tự ưu tiên
1. `REVIEW.md` — quyết định ghi đè SPEC (**cao nhất**).
2. `UI_SPEC.md` — chuẩn giao diện (token, recipe, checklist).
3. `SPEC.md` — kiến trúc, data model, IPC, tính năng.
4. `browser_profile_manager.tsx` — mockup tương tác để tham khảo hình ảnh/hành vi (KHÔNG copy nguyên file vào dự án).
5. `PROGRESS.md` — đang làm tới đâu, ghi chú bàn giao.

Khi mâu thuẫn → theo thứ tự trên. Không chắc → **dừng và hỏi**, không tự đoán.

## 3. Quy trình mỗi phiên làm việc
1. Đọc `AGENTS.md` → `PROGRESS.md` (phần "Ghi chú bàn giao" của lát gần nhất) → prompt của lát hiện tại trong `prompts/`.
2. Chỉ làm **đúng 1 lát** mỗi lần. Không làm trước việc của lát sau.
3. Chỉ sửa file thuộc phạm vi lát. Cần sửa file ngoài phạm vi → ghi lý do vào ghi chú bàn giao.
4. Xong lát: chạy `npm run typecheck` và `npm run build` (khi đã có) → phải pass.
5. Cập nhật `PROGRESS.md`: đánh dấu `[x]`, điền ngày, ghi chú bàn giao (đã làm gì, file chính, lệch spec nào, việc còn dở, lỗi đã biết).
6. Commit git: `feat(Sxx): <mô tả ngắn>`.

## 4. Quy ước code
- TypeScript strict, **không** `any` (trừ khi bất khả kháng, có comment lý do).
- Main process: `src/main/**`. Preload: `src/preload/index.ts`. Renderer: `src/renderer/src/**` (theo cấu trúc electron-vite). Kiểu dùng chung: `src/shared/**`.
- Renderer **không** import `electron`, `fs`, `path`, `better-sqlite3`. Mọi thứ qua `window.api`.
- IPC channel prefix: `browsers:*`, `profiles:*`, `proxies:*`, `app:*`, `window:*`. Event main→renderer: `profile:*`, `browsers:*`.
- Mọi handler IPC bọc bởi `wrapHandler()` → trả `{ok:true,data}` hoặc `{ok:false,error:{code,params}}`.
- Lỗi nghiệp vụ: `throw new AppError('CODE', params)`. Không throw string.
- Màu sắc: **chỉ** `var(--token)`. Không hardcode hex trong component (ngoại lệ: logo SVG trình duyệt, `text-white`, `bg-black/60`).
- Chuỗi hiển thị tiếng Việt gom trong `src/renderer/src/lib/strings.ts`.
- Không `console.log` sót trong renderer; main dùng `log.ts` đơn giản (`info/warn/error`).
- Tên file component: PascalCase. Hàm/biến: camelCase. Hằng: UPPER_SNAKE.

## 4b. Luật kỹ thuật bắt buộc (rút ra từ review S01–S04 — áp dụng cho MỌI lát)
1. **Thời gian:** luôn ISO UTC có `Z`. SQL dùng `strftime('%Y-%m-%dT%H:%M:%fZ','now')`, KHÔNG `datetime('now')`. JS dùng `new Date().toISOString()`. Hiển thị cho người dùng: `Intl.DateTimeFormat('vi-VN')` / thời gian tương đối ở renderer.
2. **Tìm kiếm chữ:** luôn qua `matchesSearch` / `normalizeSearch` trong `src/shared/search.ts` (bỏ dấu, đ→d, không phân biệt hoa thường). KHÔNG dùng SQL `LIKE` cho tìm kiếm của người dùng.
3. **Dữ liệu IPC từ renderer là không tin cậy:** handler nhận `unknown`, kiểm bằng hàm trong `src/shared/validation.ts` (thêm hàm mới vào đó nếu cần) → sai kiểu luôn là `VALIDATION_ERROR {field}`, không bao giờ rơi vào `UNKNOWN`.
4. **Lỗi main → renderer là MÃ, không phải câu chữ:** main trả `code` (+ `params`); câu tiếng Việt chỉ nằm trong `src/renderer/src/lib/strings.ts`. Ngoại lệ duy nhất: hộp thoại native do main tự hiện (`dialog.showMessageBox`) → chuỗi gom trong `src/main/strings.ts`.
5. **File trên Windows:**
   - Đóng handle (DB, stream) TRƯỚC khi rename/xoá — Windows không cho rename file đang mở.
   - Lỗi `EBUSY`/`EPERM` khi xoá/rename: thử lại 3 lần cách 500ms rồi mới báo lỗi.
   - So sánh/kiểm tra đường dẫn: `path.resolve` + `toLowerCase()`; kiểm "nằm trong thư mục X" bằng `path.relative` (không bắt đầu bằng `..`, không tuyệt đối), KHÔNG dùng `startsWith`.
6. **Process con (PowerShell, reg, taskkill):**
   - `windowsHide: true`, có timeout và kill khi treo.
   - PowerShell: đầu script luôn có `[Console]::OutputEncoding=[Text.Encoding]::UTF8;` (tên người dùng có dấu như `C:\Users\Phúc` sẽ bị vỡ nếu thiếu).
   - KHÔNG parse chữ phụ thuộc ngôn ngữ Windows (ví dụ "(Default)" sẽ thành "(Mặc định)"); dựa vào exit code hoặc JSON.
   - `spawn` với mảng args: KHÔNG tự thêm dấu nháy quanh đường dẫn (Node tự quote).
7. **Gửi event tới renderer:** luôn kiểm `!win.isDestroyed()` trước `webContents.send`.
8. **Đăng ký `ipcMain.handle` đúng 1 lần** (không đặt trong `createWindow`).
9. **Thư viện ESM-only** (uuid@14, proxy-chain@3…): main build ra CommonJS. Ưu tiên API có sẵn (`crypto.randomUUID()` thay uuid). Nếu bắt buộc dùng mà gặp `ERR_REQUIRE_ESM` → cấu hình electron-vite bundle package đó và ghi vào PROGRESS.md.
10. **Không để sót code mẫu** của template/scaffold (`ping`, `com.electron`, demo…), không `console.log` — main dùng `log.ts`. Không log mật khẩu/`passwordEnc` (kể cả khi log nguyên object).
11. **SPEC có code mẫu sai:** prompt của lát có mục "⚠ SPEC SAI" thì làm theo prompt, không làm theo code mẫu SPEC.

## 4c. Kiểm tra & bàn giao trung thực
- Mỗi lát phải chạy **cả trường hợp lỗi** ghi trong mục "Kiểm tra" của prompt, không chỉ trường hợp chạy được.
- Cái gì AI không tự chạy được (cần GUI, browser thật, proxy thật) → ghi rõ **"CHƯA KIỂM CHỨNG — cần người dùng"** + các bước để người dùng tự test. KHÔNG ghi "đã kiểm tra" khi chưa chạy.
- Có thể viết script kiểm tra tạm trong `scripts/dev/` (không đưa vào build) để test hàm thuần / service; ghi cách chạy vào bàn giao.

## 5. Không được làm
- Không đổi tech stack, không thêm thư viện ngoài danh sách trong `REVIEW.md`/`SPEC.md` mà không ghi lý do vào `PROGRESS.md`.
- Không dùng extension MV3 cho proxy auth (xem REVIEW D1).
- Không gửi password proxy đã giải mã sang renderer (REVIEW D7).
- Không bật `nodeIntegration`, không tắt `contextIsolation`, không tắt `sandbox` nếu không cần.
- Không xoá/viết lại code của lát trước nếu không được yêu cầu.

## 6. Lệnh thường dùng
```
npm install
npm run dev          # chạy app dev
npm run typecheck    # kiểm tra kiểu
npm run build        # build
npm run dist         # đóng gói NSIS (lát S19)
```
