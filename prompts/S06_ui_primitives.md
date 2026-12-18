# S06 — UI primitives

```
LÁT S06: Thư viện component cơ bản theo UI_SPEC.

Đọc: UI_SPEC.md mục 3 (Icon), 5.1 → 5.19 (Component Recipes), 7.2 (modal motion), 8 (Accessibility), 9, 10. Tham khảo hình ảnh trong browser_profile_manager.tsx (các hàm Modal, PrimaryBtn, GhostBtn, CheckCard, Field, ProxyBadge, StatusDot, BrowserIcon). REVIEW.md B5.

Nợ kỹ thuật phải xử lý ở lát này (PROGRESS.md):
- fontSize chưa kèm fontWeight → component tự thêm `font-semibold` cho text-xs / text-lg / text-xl / text-2xl (UI_SPEC 2.3).
- Focus ring toàn cục dùng box-shadow (globals.css) → Button/Card có shadow riêng phải dùng `focus-visible:ring-*` của Tailwind để không mất shadow; kiểm tra lại cả 2 theme. Xong thì gạch mục nợ trong PROGRESS.md.

Tạo trong src/renderer/src/components/ui/ (mỗi component 1 file, có props type rõ ràng, forwardRef cho input):
1. Button.tsx — variant: 'primary' | 'ghost' | 'danger' | 'link'; size 'sm'|'md'; props leftIcon, loading (spinner + disabled). Focus-visible ring theo UI_SPEC 8.2.
2. IconButton.tsx — bắt buộc prop `label` (dùng cho title + aria-label), variant default|danger.
3. Input.tsx — prop mono, leftIcon (search variant), error (viền danger + text lỗi dưới).
4. Textarea.tsx — resize-none, prop maxLength → hiển thị counter "n/max".
5. Select.tsx — native <select> theo recipe 5.4 (không dùng Radix).
6. CheckCard.tsx (recipe 5.5B) + Checkbox.tsx (5.5A). Dùng phần tử <button type="button"> với role="checkbox" aria-checked (để có sẵn Tab + Space/Enter), không dùng <div onClick>.
7. RadioCard.tsx — generic, dùng cho chọn browser (5.6), role="radio".
8. Switch.tsx (5.7).
9. SegmentedControl.tsx (5.14) — generic value/options.
10. Modal.tsx (5.8) — props: open, onClose, width, title, subtitle, children, footer. Dùng framer-motion + AnimatePresence bên trong; role="dialog" aria-modal aria-labelledby (id tạo bằng useId); Esc để đóng; click backdrop để đóng (prop closeOnBackdrop mặc định true); khoá scroll body; focus phần tử đầu tiên khi mở, trả focus khi đóng; render qua createPortal vào document.body.
    - BẮT BUỘC hỗ trợ modal chồng nhau (S13 mở ProxyManager đè lên ProfileModal; S08 ConfirmDialog đè lên modal khác): một modal-stack nhỏ (module-level hoặc Zustand) → Esc và click backdrop chỉ đóng modal TRÊN CÙNG; khoá scroll bằng bộ đếm (đóng modal dưới không mở khoá khi modal trên còn); z-index tăng theo thứ tự.
    - Focus trap: Tab / Shift+Tab xoay vòng bên trong modal trên cùng.
11. Field.tsx (5.15), SectionLabel.tsx (5.16), InfoRow.tsx (5.18), AlertBanner.tsx (5.19, variant danger|warning|info), Badge.tsx + ProxyBadge.tsx (5.11), StatusDot.tsx (5.10), EmptyState.tsx (5.17, props icon/title/description/action), Spinner.tsx, Skeleton.tsx.
12. src/renderer/src/components/BrowserIcon.tsx — SVG inline như mockup, prop id + size. Dùng useId() cho id gradient của Edge (tránh trùng id khi render nhiều icon).
13. Trang App.tsx tạm: "Storybook mini" — hiển thị mọi component ở mọi trạng thái (hover tự thử, disabled, loading, error), có nút đổi theme.

Luật: chỉ var(--token); không hex (trừ logo); không framer-motion cho hover; radius đúng token.

Kiểm tra: duyệt checklist UI_SPEC mục 10 cho từng component ở cả dark + light. Tab bàn phím thấy focus ring. Esc đóng modal. typecheck + build pass.
Trường hợp lỗi/biên bắt buộc thử (ghi kết quả):
- Mở modal A rồi mở modal B đè lên → Esc lần 1 chỉ đóng B, lần 2 đóng A; sau khi đóng hết trang cuộn lại được.
- Tab liên tục trong modal → focus không thoát ra trang phía sau.
- Button loading → bấm liên tục không gọi onClick lần 2.
- Input error + text rất dài; Textarea gõ quá maxLength không được.
- grep hex trong components/ui → 0 kết quả.
Ghi rõ trong bàn giao phần nào đã nhìn tận mắt, phần nào CHƯA KIỂM CHỨNG (AGENTS 4c).

Kết thúc: PROGRESS.md, commit "feat(S06): ui primitives".
```
