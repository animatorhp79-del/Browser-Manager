# S07 — App shell + stores

```
LÁT S07: Khung ứng dụng hoàn chỉnh với dữ liệu browser thật.

Đọc: UI_SPEC.md mục 4 (Layout), 5.13, 5.14, 6.4. SPEC.md 4.1–4.4, 4.10. Mockup: các hàm TitleBar, Sidebar, SidebarItem, Header, StatusBar trong browser_profile_manager.tsx. REVIEW.md B8, B9.

Việc cần làm:
1. stores/useBrowserStore.ts (Zustand): browsers, loading, load(), redetect(); subscribe event browsers:updated.
2. stores/useUIStore.ts: theme (đọc/ghi qua window.api.app.get/setSettings, áp data-theme lên <html>), activeBrowser: BrowserId|null, search, statusFilter, modal state: { type: 'none'|'profile-create'|'profile-edit'|'launch'|'proxy'|'settings', payload? }, openModal/closeModal.
   - Theme phải được áp TRƯỚC khi render để không nháy: preload trả theme đồng bộ? → Cách đơn giản: lưu theme thêm vào localStorage làm cache, đọc localStorage trong index.html script inline trước khi React mount; nguồn sự thật vẫn là DB.
3. components/layout/TitleBar.tsx: drag region, icon gradient + "Browser Manager", 3 WinBtn gọi window.api.window.*; nút maximize đổi icon khi đang maximize (nghe event window:maximized-changed). Double-click vùng drag = toggle maximize.
4. components/layout/Sidebar.tsx: section "Trình duyệt" (mục "Tất cả" + 3 browser, icon, count — tạm 0 cho tới S10, warning icon nếu chưa cài + tooltip "Chưa cài đặt"), divider, section "Proxy" (mục "Quản lý proxy", count tạm 0), footer: nút "Cài đặt" (mở modal settings — để S17, giờ chỉ openModal) + nút toggle theme (Sun/Moon) .
5. components/layout/Header.tsx: title (theo activeBrowser hoặc "Tất cả profile"), subtitle "N profile được tìm thấy", nút primary "Tạo profile" (openModal('profile-create')), search input (debounce 150ms vào store), SegmentedControl Tất cả/Đang mở/Đã đóng.
6. components/layout/StatusBar.tsx: "N profile đang mở" (tạm 0, click → statusFilter='running'), cảnh báo "<Tên> chưa cài đặt" cho MỖI browser thiếu (nối bằng " • "), bên phải version thật từ app.getVersion() font-mono.
7. App.tsx: layout đúng UI_SPEC 4.1, vùng content hiện EmptyState placeholder. Xoá trang storybook tạm của S06 khỏi App (có thể giữ ở route/flag dev `?dev=ui` nếu muốn).
8. Chuỗi hiển thị thêm vào lib/strings.ts.

Kiểm tra:
- App nhìn giống mockup (trừ phần profile). Kéo cửa sổ bằng title bar, min/max/close chạy.
- Sidebar thấy đúng trạng thái cài đặt thật của 3 browser; status bar cảnh báo đúng.
- Đổi theme → tắt app → mở lại vẫn giữ theme, không nháy màu.
- typecheck + build pass.

Kết thúc: PROGRESS.md, commit "feat(S07): app shell, layout, stores".
```
