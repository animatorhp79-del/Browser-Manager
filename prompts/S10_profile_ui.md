# S10 — Profile UI (grid, card, modal, filter, xoá)

```
LÁT S10: Giao diện quản lý profile, nối dữ liệu thật.

Đọc: UI_SPEC.md 5.9, 5.6, 5.17, 6.1, 6.2, 7.1. SPEC.md 4.5, 4.6, 4.11. Mockup: ProfileCard, ProfileModal, EmptyState. REVIEW.md B3, B4, C1, C9.

Việc cần làm:
1. stores/useProfileStore.ts: profiles[], loading, load(), create(), update(), remove(). Gọi window.api.profiles.*; lỗi → toastError. Sau thay đổi cập nhật state cục bộ (không reload toàn bộ).
   Tạm thời statuses: Record<string, ProfileStatus> = {} (S15 sẽ nối realtime). Selector useFilteredProfiles() lọc theo activeBrowser, statusFilter, search (không phân biệt hoa thường, bỏ dấu tiếng Việt bằng normalize('NFD').replace(/\p{Diacritic}/gu,'')).
2. stores/useProxyStore.ts (tối thiểu): proxies[], load() — để hiển thị tên/host proxy trên card và trong select. (S13 sẽ mở rộng.) Vì proxies:* chưa có (S11), store phải chịu được lỗi: bắt lỗi im lặng, proxies=[].
3. components/profile/ProfileCard.tsx: đúng UI_SPEC 5.9 + motion 7.1.
   - running → accent bar, nút "Đóng" danger (icon Square). Không running → "Mở" primary (icon Play).
   - Browser chưa cài → nút Mở disabled + title "Trình duyệt chưa được cài đặt" (C9).
   - Có proxy → dòng host:port mono + ProxyBadge; proxy bị xoá → không hiện.
   - Nút Sửa (Settings) và Xoá (Trash2) là IconButton có label.
   - Nút Mở/Đóng tạm thời: openModal('launch', profile) và close gọi stub (S14/S15).
4. components/profile/ProfileGrid.tsx: grid auto-fill 320px, AnimatePresence mode="popLayout"; loading → 6 Skeleton card.
5. components/profile/ProfileModal.tsx: create/edit, đúng UI_SPEC + SPEC 4.6:
   - Tên (required, autofocus, max 80), Trình duyệt (RadioCard 3 cái, badge ⚠ nếu chưa cài, cảnh báo dưới; KHOÁ khi edit — hiện tooltip "Không thể đổi trình duyệt sau khi tạo"), Proxy (Select: "Không dùng proxy" + list; nút link "+ Thêm proxy mới" mở modal proxy — tạm disabled tới S13), Ghi chú (Textarea max 500 counter), Tuỳ chọn mặc định (2 CheckCard).
   - Submit bằng Enter trong input tên; nút lưu loading khi đang gọi API; validate trước khi gửi (shared/validation), hiển thị lỗi dưới field.
   - Thành công → toast success, đóng modal.
6. Xoá: ConfirmDialog danger "Xoá profile "<tên>"?" — mô tả: "Toàn bộ dữ liệu trình duyệt (cookie, lịch sử, đăng nhập) của profile này sẽ bị xoá vĩnh viễn." → toast warning "Đã xoá profile ...".
7. EmptyState 2 trường hợp: chưa có profile nào ("Chưa có profile nào" + nút tạo) vs có filter nhưng không khớp ("Không tìm thấy profile phù hợp" + nút "Xoá bộ lọc").
8. Cập nhật count thật ở Sidebar (theo browser + tổng) và subtitle Header.
9. Phím tắt Ctrl+N mở modal tạo profile (khi không có modal nào đang mở).

Kiểm tra: tạo 3 profile 3 browser → card hiện, count sidebar đúng; sửa ghi chú → card cập nhật; tìm "marketing" và "chưa" (có dấu/không dấu) ra đúng; xoá → confirm → biến mất + thư mục bị xoá; 0 / 1 / 30 profile hiển thị ổn; text tên rất dài truncate; dark + light; typecheck + build pass.

Kết thúc: PROGRESS.md, commit "feat(S10): profile ui".
```
