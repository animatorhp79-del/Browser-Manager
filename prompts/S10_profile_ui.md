# S10 — Profile UI (grid, card, modal, filter, xoá)

```
LÁT S10: Giao diện quản lý profile, nối dữ liệu thật.

Đọc: UI_SPEC.md 5.9, 5.6, 5.17, 6.1, 6.2, 7.1. SPEC.md 4.5, 4.6, 4.11. Mockup: ProfileCard, ProfileModal, EmptyState. REVIEW.md B3, B4, C1, C9.

Việc cần làm:
1. stores/useProfileStore.ts: profiles[], loading, load(), create(), update(), remove(). Gọi window.api.profiles.*; lỗi → toastError. Sau thay đổi cập nhật state cục bộ (không reload toàn bộ).
   Tạm thời statuses: Record<string, ProfileStatus> = {} (S15 sẽ nối realtime). Selector useFilteredProfiles() lọc theo activeBrowser, statusFilter, search — search dùng `matchesSearch` từ @shared/search (AGENTS 4b.2), KHÔNG tự viết lại. Dùng useMemo / selector ổn định để không render lại cả grid mỗi lần gõ.
2. stores/useProxyStore.ts (tối thiểu): proxies[], load() — để hiển thị tên/host proxy trên card và trong select. (S13 sẽ mở rộng.) Vì proxies:* chưa có (S11), store phải chịu được lỗi: bắt lỗi im lặng, proxies=[].
3. components/profile/ProfileCard.tsx: đúng UI_SPEC 5.9 + motion 7.1.
   - running → accent bar, nút "Đóng" danger (icon Square). Không running → "Mở" primary (icon Play).
   - Browser chưa cài → nút Mở disabled + title "Trình duyệt chưa được cài đặt" (C9).
   - Có proxy → dòng host:port mono + ProxyBadge (thêm class `select-text` để copy được — nợ kỹ thuật S02); proxy bị xoá → không hiện.
   - Tên/ghi chú dài → truncate + title đầy đủ.
   - Nút Sửa (Settings) và Xoá (Trash2) là IconButton có label.
   - Nút Mở/Đóng tạm thời: openModal('launch', profile) và close gọi stub (S14/S15).
4. components/profile/ProfileGrid.tsx: grid auto-fill 320px, AnimatePresence mode="popLayout"; loading → 6 Skeleton card.
   ⚠ Bẫy framer-motion: với mode="popLayout", con trực tiếp của AnimatePresence phải là motion component hoặc nhận ref (React 19: ref là prop thường) — nếu không sẽ có cảnh báo và hiệu ứng exit lỗi. key = profile.id.
5. components/profile/ProfileModal.tsx: create/edit, đúng UI_SPEC + SPEC 4.6:
   - Tên (required, autofocus, max 80), Trình duyệt (RadioCard 3 cái, badge ⚠ nếu chưa cài, cảnh báo dưới; KHOÁ khi edit — hiện tooltip "Không thể đổi trình duyệt sau khi tạo"), Proxy (Select: "Không dùng proxy" + list; nút link "+ Thêm proxy mới" mở modal proxy — tạm disabled tới S13), Ghi chú (Textarea max 500 counter), Tuỳ chọn mặc định (2 CheckCard).
   - Submit bằng Enter trong input tên (bỏ qua khi `e.nativeEvent.isComposing`); nút lưu loading khi đang gọi API và chặn bấm lần 2; validate trước khi gửi (validateCreateProfileInput / validateUpdateProfileInput), lỗi VALIDATION_ERROR từ main cũng hiện dưới đúng field (dựa vào params.field).
   - Mở modal sửa profile A rồi đóng, mở tạo mới → form phải trống (reset state theo modal/payload).
   - Thành công → toast success, đóng modal.
6. Xoá: ConfirmDialog danger "Xoá profile "<tên>"?" — mô tả: "Toàn bộ dữ liệu trình duyệt (cookie, lịch sử, đăng nhập) của profile này sẽ bị xoá vĩnh viễn." → toast warning "Đã xoá profile ...".
7. EmptyState 2 trường hợp: chưa có profile nào ("Chưa có profile nào" + nút tạo) vs có filter nhưng không khớp ("Không tìm thấy profile phù hợp" + nút "Xoá bộ lọc").
8. Cập nhật count thật ở Sidebar (theo browser + tổng) và subtitle Header.
9. Phím tắt Ctrl+N mở modal tạo profile (khi không có modal nào đang mở).

Kiểm tra (ghi kết quả từng dòng): tạo 3 profile 3 browser → card hiện, count sidebar đúng; sửa ghi chú → card cập nhật; tìm "marketing" và "chưa" (có dấu/không dấu) ra đúng; xoá → confirm → biến mất + thư mục bị xoá; 0 / 1 / 30 profile hiển thị ổn; text tên rất dài truncate; dark + light; typecheck + build pass.
Trường hợp lỗi/biên bắt buộc thử:
- Tìm "an do" ra profile tên "Ấn Độ"; tìm "%" không ra tất cả.
- Bấm "Lưu" 2 lần thật nhanh → chỉ tạo 1 profile.
- Tạo với tên chỉ có dấu cách → lỗi hiện dưới ô Tên, không gọi API.
- Xoá → ở confirm nhấn Esc → profile còn nguyên.
- Xoá thất bại (giữ khoá 1 file trong thư mục profile) → toast lỗi tiếng Việt, card KHÔNG biến mất.
- Ctrl+N khi đang mở modal khác → không mở thêm modal.

Kết thúc: PROGRESS.md, commit "feat(S10): profile ui".
```
