# S19 — Đóng gói NSIS

```
LÁT S19: Tạo bộ cài Windows.

Đọc: SPEC.md Step 11, mục 11 ghi chú 8. REVIEW.md C7.

Việc cần làm:
1. electron-builder.yml:
   - appId: com.browsermanager.app, productName: Browser Manager
   - directories.output: release/${version}
   - files: chỉ out/** và package.json (loại src, docs, prompts, *.md)
   - asar: true, asarUnpack: ['**/*.node'] (better-sqlite3)
   - win: target nsis x64, icon build/icon.ico
   - nsis: oneClick false, allowToChangeInstallationDirectory true, perMachine false, createDesktopShortcut true, shortcutName "Browser Manager", language tiếng Việt nếu có (installerLanguages: vi_VN), deleteAppDataOnUninstall false (giữ profile người dùng khi gỡ — ghi rõ trong PROGRESS.md).
2. build/icon.ico 256×256 (đa kích thước 16/32/48/256): tạo từ một SVG đơn giản (ô vuông bo góc gradient #6366F1→#8B5CF6 + icon Layers trắng). Có thể viết script node dùng sharp/png-to-ico làm devDependency (ghi lý do vào PROGRESS.md), hoặc người dùng tự cung cấp — nếu không tạo được thì DỪNG và hỏi.
3. Script: "dist": "npm run build && electron-builder --win --x64".
4. Kiểm tra code không còn đường dẫn phụ thuộc thư mục dev (app.getAppPath()/resources…) — sau D1 không còn resources/proxy-extension; xác nhận lại bằng grep.
5. Bật sandbox/CSP: thêm Content-Security-Policy meta trong renderer index.html (default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:). Tắt DevTools và menu mặc định ở bản packaged (Menu.setApplicationMenu(null)).
6. Ghi vào README.md (tạo mới, ngắn): yêu cầu hệ thống, cách cài, nơi lưu dữ liệu, cách build.

Kiểm tra:
- npm run dist tạo được file .exe trong release/1.0.0.
- Cài trên máy (tốt nhất máy ảo Windows sạch, không có Node): mở được app, tạo profile, mở Chrome, proxy chạy, DB tạo trong %APPDATA%\Browser Manager.
- Gỡ cài đặt → dữ liệu %APPDATA% vẫn còn.
- Ghi kích thước file cài vào PROGRESS.md.

Kết thúc: PROGRESS.md, commit "build(S19): electron-builder nsis".
```
