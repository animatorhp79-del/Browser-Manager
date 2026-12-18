# S17 — Settings, single-instance, thoát app

```
LÁT S17: Màn hình cài đặt và các hành vi cấp ứng dụng.

Đọc: SPEC.md 4.3 (Settings), 4.10. REVIEW.md C3, C4. src/main/index.ts, stores/useUIStore.ts.

Việc cần làm:
1. Single instance (C4): app.requestSingleInstanceLock(); không lấy được → app.quit(). 'second-instance' → restore + focus cửa sổ chính.
2. Lưu kích thước/vị trí/maximize cửa sổ vào settings (key 'window.bounds'), khôi phục khi mở; nếu vị trí nằm ngoài mọi màn hình hiện tại (screen.getAllDisplays) → căn giữa.
3. components/settings/SettingsModal.tsx (width 520), mở từ nút "Cài đặt" ở sidebar:
   - Giao diện: SegmentedControl Tối / Sáng.
   - Trình duyệt: danh sách 3 browser (icon, tên, trạng thái Đã cài/Chưa cài, version, đường dẫn exe mono có truncate + title) + nút "Kiểm tra lại" (redetect, loading, toast kết quả).
   - Dữ liệu: đường dẫn thư mục dữ liệu (mono) + nút "Mở thư mục"; dung lượng thư mục profiles (tính ở main, async, hiển thị "Đang tính…" — thêm IPC app:getDataSize).
   - Về ứng dụng: tên, version, nút "Mở thư mục log".
4. StatusBar: click cảnh báo browser chưa cài → mở SettingsModal ở mục Trình duyệt. Nút nhỏ mở DevTools chỉ khi !app.isPackaged (SPEC 4.10) — thêm IPC window:toggleDevTools chỉ đăng ký ở dev.
5. Chuyển nút toggle theme ở sidebar footer: giữ nút (tiện) nhưng đồng bộ với SettingsModal.
6. Tự kiểm tra lại browser khi cửa sổ app được focus lại sau ≥ 60s không focus (người dùng có thể vừa cài Cốc Cốc).

Kiểm tra: mở app lần 2 → focus cửa sổ cũ, không mở cửa sổ mới; đổi kích thước, tắt, mở lại → giữ nguyên; Settings hiển thị đúng; "Kiểm tra lại" sau khi cài/gỡ browser cập nhật sidebar + status bar; typecheck + build pass.

Kết thúc: PROGRESS.md, commit "feat(S17): settings, single instance, window state".
```
