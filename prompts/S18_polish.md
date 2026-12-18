# S18 — Polish: motion, phím tắt, a11y, skeleton

```
LÁT S18: Hoàn thiện trải nghiệm. KHÔNG thêm tính năng mới.

Đọc: UI_SPEC.md mục 7 (Motion), 8 (Accessibility), 9 (Do & Don't), 10 (Checklist). SPEC.md 3.5, Step 10.

Việc cần làm:
0. Mở PROGRESS.md mục "Lỗi đã biết / nợ kỹ thuật": xử lý hết các mục còn lại hoặc ghi lý do để lại.
1. Rà soát TOÀN BỘ component trong src/renderer theo UI_SPEC mục 10 — lập bảng kết quả (component × tiêu chí) trong PROGRESS.md, sửa mọi mục không đạt:
   - grep hex color (#[0-9a-fA-F]{3,8}) trong renderer → chỉ còn trong BrowserIcon.
   - grep console.log → xoá.
   - grep TODO → xử lý hoặc chuyển vào "Nợ kỹ thuật" của PROGRESS.md (TODO(S16) phải đã hết).
   - Icon-only button đều có label.
   - Rà lại luật AGENTS mục 4b: grep `datetime('now')`, ` LIKE `, `localStorage`, `reg query`, `startsWith(` trên đường dẫn, `console.log`, `webContents.send` không kèm kiểm isDestroyed, PowerShell thiếu OutputEncoding → sửa mọi chỗ vi phạm.
2. Motion: kiểm tra card enter/exit/layout, modal, toast đúng thông số mục 7. Thêm `prefers-reduced-motion`: tắt animation framer-motion (dùng MotionConfig reducedMotion="user") và keyframe ping.
3. Phím tắt: Ctrl+N tạo profile, Ctrl+F focus ô tìm kiếm, Ctrl+P mở quản lý proxy, Esc đóng modal trên cùng (chỉ 1 modal mỗi lần nhấn), Enter submit form. Hiển thị gợi ý phím tắt trong title của nút tương ứng.
4. Loading: skeleton grid khi tải profile lần đầu; skeleton sidebar count; nút có trạng thái loading đều chặn double-click.
5. Text tiếng Việt: rà toàn bộ chuỗi (không còn "profiles", "s" số nhiều, không lẫn tiếng Anh trừ thuật ngữ Proxy/Profile/Incognito); đảm bảo mọi chuỗi đã nằm trong lib/strings.ts.
6. Xoá nút test toast tạm ở S08 và trang storybook dev (hoặc giữ sau cờ ?dev=ui chỉ khi !app.isPackaged).
7. Kiểm tra 0 / 1 / 100 profile (viết script dev tạo nhanh 100 profile qua DevTools rồi xoá) — cuộn mượt, tìm kiếm không giật.
8. Error boundary React toàn app: lỗi render → màn hình "Đã xảy ra lỗi" + nút "Tải lại" (window.location.reload) + ghi log qua IPC app:logRendererError.

Kiểm tra: checklist mục 10 đạt 100% ở cả dark + light; phím tắt chạy; bật "Show animations = off" trong Windows → không còn animation; typecheck + build pass.
Trường hợp lỗi/biên bắt buộc thử:
- Ném lỗi tạm trong 1 component (rồi bỏ) → thấy màn hình "Đã xảy ra lỗi" + nút Tải lại, log có ghi.
- Ctrl+F khi đang mở modal → không nhảy focus ra sau modal.
- Esc khi có 2 modal chồng → chỉ đóng modal trên cùng.
- 100 profile: gõ tìm kiếm liên tục không khựng.

Kết thúc: PROGRESS.md (kèm bảng checklist), commit "feat(S18): polish, a11y, shortcuts".
```
