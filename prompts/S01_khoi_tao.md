# S01 — Khởi tạo dự án electron-vite + git

```
LÁT S01: Khởi tạo dự án.

Bối cảnh: thư mục hiện tại chỉ có tài liệu (SPEC.md, UI_SPEC.md, REVIEW.md, AGENTS.md, PROGRESS.md, prompts/, browser_profile_manager.tsx). Chưa có code, chưa có git.

Đọc: AGENTS.md, REVIEW.md mục A6 + C7, SPEC.md mục 2 và 7.

Việc cần làm:
1. `git init`, tạo .gitignore (node_modules, out, dist, release, *.log, .env).
   Commit đầu tiên chỉ chứa tài liệu: "docs: spec, review, prompts".
2. Scaffold electron-vite template react-ts NGAY TRONG thư mục hiện tại (không tạo thư mục con). Nếu công cụ scaffold không cho tạo vào thư mục có file, hãy scaffold vào thư mục tạm rồi di chuyển file sang, KHÔNG ghi đè các file .md và prompts/.
3. Đặt package.json: name "browser-profile-manager", productName "Browser Manager", version "1.0.0".
4. Cài dependencies (đúng danh sách, không thêm):
   - deps: zustand, framer-motion, lucide-react, clsx, tailwind-merge, better-sqlite3, uuid, proxy-chain, socks-proxy-agent, undici
   - devDeps: tailwindcss@^3.4, postcss, autoprefixer, @types/better-sqlite3, @types/uuid, electron-builder
   KHÔNG cài: ps-list, node-fetch, https-proxy-agent, Radix (chưa cần).
5. Thêm script: "postinstall": "electron-builder install-app-deps", đảm bảo có "typecheck".
6. BrowserWindow trong src/main/index.ts:
   - frame: false, width 1280, height 800, minWidth 960, minHeight 600
   - backgroundColor '#0B0D12', show: false rồi show khi 'ready-to-show'
   - webPreferences: preload, contextIsolation: true, nodeIntegration: false, sandbox: false (cần cho preload electron-vite)
7. Xoá nội dung demo của template trong renderer, App.tsx chỉ render "Browser Manager" giữa màn hình.
8. Bật TypeScript strict ở tất cả tsconfig.
9. Tạo thư mục rỗng có .gitkeep: src/shared, src/main/services, src/main/db, src/main/utils.

Không làm: Tailwind config, UI, DB (để lát sau).

Kiểm tra:
- npm install chạy xong, better-sqlite3 được rebuild cho Electron không lỗi.
- npm run dev mở cửa sổ không viền, nền tối, chữ "Browser Manager".
- npm run typecheck và npm run build pass.

Kết thúc: cập nhật PROGRESS.md (S01 [x], ghi chú bàn giao: phiên bản Electron/Node thực tế, cấu trúc thư mục renderer thực tế — ví dụ src/renderer/src/...), commit "feat(S01): scaffold electron-vite react-ts".
```

## Kiểm tra thủ công (cho bạn)
- `npm run dev` → cửa sổ frameless nền tối hiện ra. (Chưa kéo/đóng được cửa sổ — bình thường, S05/S07 sẽ làm. Đóng bằng Ctrl+C ở terminal.)
- `git log` có 2 commit.
