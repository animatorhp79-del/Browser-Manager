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
