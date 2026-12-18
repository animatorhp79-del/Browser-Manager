# S08 — Toast + ConfirmDialog + error mapper

```
LÁT S08: Hệ thống phản hồi người dùng.

Đọc: UI_SPEC.md 5.12, 7.3. SPEC.md 4.9, 9. REVIEW.md C1, C10, bảng Error code bổ sung.

Việc cần làm:
1. stores/useToastStore.ts: toasts[], push({type, title, message?, duration?}) → id, dismiss(id). Duration mặc định: success/info 4000, warning 6000, error không tự tắt. Tối đa 5 toast, quá thì bỏ cái cũ nhất. Hover vào toast → tạm dừng đếm giờ.
2. components/ui/ToastStack.tsx: vị trí/animation đúng UI_SPEC 5.12 (bottom-12 right-4, z-40), icon badge theo type, nút ×, thanh progress mỏng chạy (linear) cho toast tự tắt (SPEC 4.9). role="status" aria-live="polite" (error: role="alert").
3. lib/errors.ts: errorMessage(err: unknown): string — nhận object {code, params} từ preload, tra bảng message tiếng Việt (SPEC §9 + REVIEW), thay {name}/{reason}/{err}/{field}; lỗi lạ → "Đã xảy ra lỗi không xác định". Helper toastError(err) = push error toast.
4. components/ui/ConfirmDialog.tsx + stores/useConfirmStore.ts: API dạng promise `const ok = await confirm({ title, message, confirmText, danger: true })`. Dùng Modal của S06, width 420, nút Huỷ (ghost) + nút xác nhận (danger hoặc primary). Enter = xác nhận, Esc = huỷ.
5. Gắn ToastStack + ConfirmHost vào App.tsx.
6. Khi khởi động, nếu main có startup warning DB_CORRUPTED (S04) → expose qua app:getStartupWarnings (thêm channel vào shared/ipc.ts + preload + handler) và hiện toast warning.
7. Nút test tạm trong Sidebar footer (chỉ khi import.meta.env.DEV): bắn 4 loại toast + mở confirm. Ghi chú TODO xoá ở S18.

Kiểm tra: 4 loại toast đúng màu/thời gian; error không tự tắt; confirm trả true/false đúng; dark + light ổn; typecheck + build pass.

Kết thúc: PROGRESS.md, commit "feat(S08): toast, confirm dialog, error messages".
```
