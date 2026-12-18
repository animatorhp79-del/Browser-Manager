# S13 — Proxy UI (modal quản lý)

```
LÁT S13: Modal quản lý proxy 2 cột.

Đọc: UI_SPEC.md 5.11, 6.2, 6.3. SPEC.md 4.8. Mockup: ProxyModal, ProxyBadge. REVIEW.md B7, D7. PROGRESS.md ghi chú S12 (có testDraft hay không).

Việc cần làm:
1. Mở rộng stores/useProxyStore.ts: load, create, update, remove, test(id) (lưu trạng thái testing theo id), selectedId.
2. components/proxy/ProxyManagerModal.tsx (width 720, cột trái 240px, cao 380px):
   - Header: "Quản lý proxy" + "N proxy đã lưu".
   - Cột trái: danh sách (tên, ProxyBadge, host:port mono, chấm xanh/đỏ theo lastTest.ok nếu có). Mục đang chọn bg-active. Rỗng → mini empty state "Chưa có proxy nào".
   - Cột phải: ProxyForm cho proxy đang chọn hoặc proxy mới.
   - Footer: "+ Thêm proxy mới" (bên trái), "Đóng" (link, bên phải).
3. components/proxy/ProxyForm.tsx:
   - Tên, Loại (SegmentedControl HTTP/HTTPS/SOCKS4/SOCKS5), Host + Port (grid 1fr_120px, mono), khu "Xác thực" thu gọn được (mặc định mở nếu proxy có username): Username, Password (type=password, có nút hiện/ẩn; placeholder "••••••• (đã lưu)" nếu hasPassword; nút "Xoá mật khẩu" nếu hasPassword).
   - Dán nhanh: ô host chấp nhận dán chuỗi dạng `host:port`, `host:port:user:pass`, `type://user:pass@host:port` → tự tách điền các trường. Viết hàm thuần parseProxyString trong src/shared (dùng lại + dễ test): password chứa ':' (`host:port:user:pa:ss`) → phần còn lại sau user là password; dạng URL thì decodeURIComponent user/pass; type lạ hoặc port không phải số → không tự điền, giữ nguyên chuỗi để người dùng sửa.
   - Kết quả test: map ProxyTestResult.error (mã, REVIEW D12) sang câu tiếng Việt trong lib/strings.ts; `detail` chỉ hiện trong title (tooltip).
   - host:port và IP kết quả có class `select-text` (nợ kỹ thuật S02).
   - Nút "Test kết nối" (loading) → kết quả: AlertBanner success "Kết nối thành công • IP: x • VN • 124ms" hoặc danger với lý do. Proxy chưa lưu và không có testDraft → nút test disabled + tooltip "Lưu proxy trước khi test".
   - Nút Huỷ (reset form) + Lưu (primary). Validate hiển thị lỗi dưới field.
   - Nút Xoá (danger, chỉ khi đang sửa) → ConfirmDialog; nếu affectedProfiles > 0 thì message nói rõ "N profile đang dùng proxy này sẽ chuyển về không dùng proxy". Sau xoá → reload profile store.
   - Rời proxy đang sửa dở (chọn proxy khác) khi form có thay đổi → confirm "Bỏ thay đổi chưa lưu?".
4. Sidebar: count proxy thật; click "Quản lý proxy" mở modal.
5. ProfileModal: bật nút "+ Thêm proxy mới" → mở ProxyManagerModal ở chế độ tạo mới, LƯU XONG thì quay lại ProfileModal với proxy mới được chọn sẵn (không mất dữ liệu đang nhập trong ProfileModal). Cách làm gợi ý: stack modal (ProfileModal vẫn mount phía dưới) hoặc lưu draft trong store.

Kiểm tra (ghi kết quả từng dòng): thêm/sửa/xoá/test proxy; dán "1.2.3.4:8080:user:pass" tự tách đúng; xoá proxy đang được profile dùng → card profile mất dòng proxy; luồng thêm proxy từ ProfileModal giữ nguyên dữ liệu; dark + light; typecheck + build pass.
Trường hợp lỗi/biên bắt buộc thử:
- Dán "1.2.3.4:8080:user:pa:ss" → password "pa:ss"; dán "socks5://u%40x:p@h.com:1080" → user "u@x"; dán "abc" → không vỡ form.
- Sửa proxy có mật khẩu, không đụng ô password, bấm Lưu → hasPassword vẫn true.
- Đang sửa dở proxy A, bấm proxy B → hỏi "Bỏ thay đổi chưa lưu?"; chọn Huỷ → vẫn ở A với dữ liệu đang gõ.
- Đang mở ProxyManager đè lên ProfileModal → Esc chỉ đóng ProxyManager, dữ liệu ProfileModal còn nguyên.
- Test proxy sai → banner đỏ tiếng Việt, không phải chữ tiếng Anh hay mã lỗi.

Kết thúc: PROGRESS.md, commit "feat(S13): proxy manager ui".
```
