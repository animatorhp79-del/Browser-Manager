# PROGRESS.md — Tiến độ & bàn giao

> AI cập nhật file này **sau mỗi lát**. Người dùng đổi tài khoản AI chỉ cần đưa prompt `prompts/00_BAT_DAU_PHIEN.md`.

## Trạng thái

| Lát | Tên | Trạng thái | Ngày | Ghi chú ngắn |
|---|---|---|---|---|
| S01 | Khởi tạo dự án electron-vite + git | [x] | 2026-12-18 | Electron 44.13.3, Node v26.13.1; typecheck+build pass |
| S02 | Tailwind + design tokens + helpers | [ ] | | |
| S03 | Shared types + AppError + IPC wrapper | [ ] | | |
| S04 | Database + migrations + repositories | [ ] | | |
| S05 | Browser detector + preload API + window controls | [ ] | | |
| S06 | UI primitives | [ ] | | |
| S07 | App shell (TitleBar, Sidebar, Header, StatusBar) + stores | [ ] | | |
| S08 | Toast + ConfirmDialog + error mapper | [ ] | | |
| S09 | Profile service (main) + IPC | [ ] | | |
| S10 | Profile UI (grid, card, modal, filter, xoá) | [ ] | | |
| S11 | Proxy service (main) + mã hoá | [ ] | | |
| S12 | Test proxy | [ ] | | |
| S13 | Proxy UI (modal quản lý) | [ ] | | |
| S14 | Prefs manager + Launcher (proxy không auth) + LaunchModal | [ ] | | |
| S15 | Process monitor + đóng profile + realtime | [ ] | | |
| S16 | Proxy có xác thực qua local forwarder | [ ] | | |
| S17 | Settings, single-instance, thoát app | [ ] | | |
| S18 | Polish: motion, phím tắt, a11y, skeleton | [ ] | | |
| S19 | Đóng gói NSIS | [ ] | | |
| S20 | Nghiệm thu theo Acceptance Criteria | [ ] | | |

## Lệch spec đã chấp nhận
_(ghi lại mọi chỗ làm khác SPEC/UI_SPEC/REVIEW kèm lý do)_

- 

## Lỗi đã biết / nợ kỹ thuật

- 

## Ghi chú bàn giao (mới nhất ở trên cùng)

### S01 — Khởi tạo dự án electron-vite + git — 2026-12-18
- Đã làm: git init + commit tài liệu; scaffold electron-vite react-ts ngay trong thư mục dự án (không ghi đè .md/prompts/); package.json name browser-profile-manager, productName Browser Manager, version 1.0.0, postinstall electron-builder install-app-deps; cài đúng deps/devDeps S01; BrowserWindow frame:false 1280x800 min 960x600 nền #0B0D12, show khi ready-to-show, contextIsolation true/nodeIntegration false/sandbox false; App.tsx chỉ hiện "Browser Manager"; TypeScript strict; .gitkeep ở src/shared, src/main/services, src/main/db, src/main/utils.
- File chính: package.json, src/main/index.ts, src/preload/index.ts, src/renderer/index.html, src/renderer/src/App.tsx. Cấu trúc renderer thực tế: src/renderer/index.html + src/renderer/src/...
- Cách kiểm tra: npm install xong, postinstall rebuild better-sqlite3 cho Electron 44.13.3 không lỗi; npm run typecheck pass; npm run build pass (out/main, out/preload, out/renderer). Node v26.13.1, npm 11.20.0.
- Còn dở / cần lát sau biết: chưa kiểm chứng GUI bằng npm run dev (làm qua SSH); S02 làm Tailwind + tokens. Cảnh báo peer eslint khi npm install (không chặn build).
- Lỗi đã biết: không.

<!--
Mẫu:
### Sxx — <tên> — <YYYY-MM-DD>
- Đã làm:
- File chính:
- Cách kiểm tra:
- Còn dở / cần lát sau biết:
- Lỗi đã biết:
-->
