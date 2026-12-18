# S02 — Tailwind + design tokens + helpers

```
LÁT S02: Cài đặt design system nền tảng.

Đọc: UI_SPEC.md mục 2 (toàn bộ Design Tokens), mục 2.7 z-index, mục 9 Do & Don't. REVIEW.md mục B2, B5.

Việc cần làm (trong thư mục renderer thực tế, xem PROGRESS.md S01):
1. tailwind.config.js + postcss.config.js. content trỏ đúng vào renderer (index.html + **/*.{ts,tsx}).
   theme.extend: fontFamily sans/mono theo UI_SPEC 2.3; fontSize theo bảng UI_SPEC 2.3 (xs 11, sm 12, base 13, md 14, lg 15, xl 20, 2xl 24 — kèm lineHeight); borderRadius sm/md/lg/xl/full map sang var(--r-*); zIndex 60.
   KHÔNG map màu vào theme — component sẽ dùng cú pháp bg-[var(--bg-elevated)] như UI_SPEC.
2. styles/tokens.css: copy CHÍNH XÁC token dark (:root) + light ([data-theme="light"]) + motion + font vars từ UI_SPEC 2.1, 2.2, 2.3, 2.6.
3. styles/globals.css: @tailwind base/components/utilities; import tokens.css; body nền var(--bg-base), chữ var(--text-primary), font-size 13px, -webkit-font-smoothing; scrollbar 8px như mockup; keyframes ping-slow (UI_SPEC 5.10); user-select none cho chrome UI nhưng cho phép select trong input/textarea; focus-visible mặc định theo UI_SPEC 8.2.
4. Font: dùng font hệ thống trước (Inter nếu máy có, fallback Segoe UI). KHÔNG tải font từ Google CDN (app offline). Nếu muốn nhúng Inter, đặt file woff2 vào renderer/assets/fonts và @font-face — tuỳ chọn.
5. lib/cn.ts: export function cn(...inputs) = twMerge(clsx(inputs)).
6. lib/strings.ts: khởi tạo object STRINGS rỗng có cấu trúc nhóm (app, sidebar, profile, proxy, launch, toast, error) — sẽ bổ sung dần.
7. Trang App.tsx tạm thời: hiển thị một "token preview" nhỏ: 5 ô màu bg-*, 3 màu text, 4 màu semantic, 1 nút gradient, 1 nút đổi data-theme light/dark để kiểm tra 2 theme. (Trang này sẽ bị thay ở S07.)

Không làm: component UI thật, IPC.

Kiểm tra: npm run dev → thấy preview, bấm đổi theme màu đổi đúng; typecheck + build pass.

Kết thúc: cập nhật PROGRESS.md, commit "feat(S02): tailwind + design tokens".
```

## Kiểm tra thủ công
- Đổi theme qua lại: nền, chữ, viền thay đổi, không còn chỗ nào trắng/đen "cứng".
