# S08 — Toast + ConfirmDialog + error mapper

```
LÁT S08: Hệ thống phản hồi người dùng.

Đọc: UI_SPEC.md 5.12, 7.3. SPEC.md 4.9, 9. REVIEW.md C1, C10, bảng Error code bổ sung.

Việc cần làm:
1. stores/useToastStore.ts: toasts[], push({type, title, message?, duration?}) → id, dismiss(id). Duration mặc định: success/info 4000, warning 6000, error không tự tắt. Tối đa 5 toast, quá thì bỏ cái cũ nhất. Hover vào toast → tạm dừng đếm giờ.
2. components/ui/ToastStack.tsx: vị trí/animation đúng UI_SPEC 5.12 (bottom-12 right-4, z-40), icon badge theo type, nút ×, thanh progress mỏng chạy (linear) cho toast tự tắt (SPEC 4.9). role="status" aria-live="polite" (error: role="alert").
3. lib/errors.ts: errorMessage(err: unknown): string — nhận object {code, params} từ preload, tra bảng message tiếng Việt (SPEC §9 + REVIEW, đặt trong lib/strings.ts), thay {name}/{reason}/{err}/{field}; lỗi lạ (không phải object, code không có trong bảng, Error thường) → "Đã xảy ra lỗi không xác định". Thiếu param → bỏ trống, không hiện "{field}" nguyên văn.
   - VALIDATION_ERROR: map tên field sang tiếng Việt (name→"Tên", notes→"Ghi chú", host→"Host", port→"Cổng", browserId→"Trình duyệt", type→"Loại proxy"…).
   - Helper toastError(err) = push error toast.
4. components/ui/ConfirmDialog.tsx + stores/useConfirmStore.ts: API dạng promise `const ok = await confirm({ title, message, confirmText, danger: true })`. Dùng Modal của S06 (phải chồng được lên modal khác), width 420, nút Huỷ (ghost) + nút xác nhận (danger hoặc primary). Esc / click backdrop = huỷ (resolve false — promise LUÔN được resolve, không treo).
   - An toàn: danger=true → focus mặc định ở nút "Huỷ" (Enter khi vừa mở KHÔNG được xoá dữ liệu); danger=false → focus nút xác nhận. Enter kích hoạt nút đang focus.
   - Gọi confirm() khi đang có confirm khác mở → xếp hàng hoặc resolve false cái cũ; ghi rõ cách chọn.
5. Gắn ToastStack + ConfirmHost vào App.tsx.
6. Khi khởi động, nếu main có startup warning DB_CORRUPTED (S04) → expose qua app:getStartupWarnings (thêm channel vào shared/ipc.ts + preload + handler) và hiện toast warning.
7. Nút test tạm trong Sidebar footer (chỉ khi import.meta.env.DEV): bắn 4 loại toast + mở confirm. Ghi chú TODO xoá ở S18.

Kiểm tra: 4 loại toast đúng màu/thời gian; error không tự tắt; confirm trả true/false đúng; dark + light ổn; typecheck + build pass.
Trường hợp lỗi/biên bắt buộc thử (ghi kết quả):
- errorMessage(null), errorMessage('abc'), errorMessage(new Error('x')), errorMessage({code:'KHONG_CO'}) → đều ra câu chung, không crash.
- errorMessage({code:'VALIDATION_ERROR', params:{field:'port'}}) → "Dữ liệu không hợp lệ: Cổng".
- Bắn 7 toast liên tục → chỉ còn 5, cái cũ nhất bị bỏ.
- Mở confirm danger rồi nhấn Enter ngay → kết quả false (focus ở Huỷ).
- Confirm mở đè lên một Modal khác → Esc chỉ đóng confirm.
- Tạo file DB rác để thử DB_CORRUPTED (đổi tên DB thật trước, xong trả lại) → toast warning hiện khi mở app.

Kết thúc: PROGRESS.md, commit "feat(S08): toast, confirm dialog, error messages".
```
