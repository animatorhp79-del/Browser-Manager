# S17 — Settings, single-instance, thoát app

```
LÁT S17: Màn hình cài đặt và các hành vi cấp ứng dụng.

Đọc: SPEC.md 4.3 (Settings), 4.10. REVIEW.md C3, C4. src/main/index.ts, stores/useUIStore.ts.

Việc cần làm:
1. Single instance (C4): app.requestSingleInstanceLock() ở ĐẦU src/main/index.ts — TRƯỚC whenReady, trước openDb và trước khi khởi động process monitor (instance thứ 2 không được đụng DB/log). Không lấy được → app.quit() và return ngay (không chạy phần còn lại). 'second-instance' → nếu minimized thì restore, rồi show + focus cửa sổ chính.
2. Lưu kích thước/vị trí/maximize cửa sổ vào settings (key 'window.bounds'), khôi phục khi mở; nếu vị trí nằm ngoài mọi màn hình hiện tại (screen.getAllDisplays) → căn giữa.
   - Lưu `getNormalBounds()` (không phải getBounds) để khi đang maximize vẫn nhớ kích thước thường; lưu trong sự kiện 'close' (trước khi cửa sổ bị huỷ) + debounce 500ms khi resize/move.
   - Giá trị đọc ra phải qua kiểm tra (số hữu hạn, width ≥ 960, height ≥ 600); hỏng → bỏ qua, dùng mặc định.
3. components/settings/SettingsModal.tsx (width 520), mở từ nút "Cài đặt" ở sidebar:
   - Giao diện: SegmentedControl Tối / Sáng.
   - Trình duyệt: danh sách 3 browser (icon, tên, trạng thái Đã cài/Chưa cài, version, đường dẫn exe mono có truncate + title) + nút "Kiểm tra lại" (redetect, loading, toast kết quả).
   - Dữ liệu: đường dẫn thư mục dữ liệu (mono, select-text) + nút "Mở thư mục"; dung lượng thư mục profiles (tính ở main, async, hiển thị "Đang tính…" — thêm IPC app:getDataSize).
     ⚠ Thư mục 1 profile Chrome có thể có hàng chục nghìn file: dùng fs.promises đệ quy có giới hạn song song (~16), KHÔNG dùng hàm sync (treo cả app); bỏ qua file lỗi EBUSY/EPERM/ENOENT; không theo symlink/junction; timeout 30s → trả kết quả gần đúng kèm cờ.
   - Về ứng dụng: tên, version, nút "Mở thư mục log".
4. StatusBar: click cảnh báo browser chưa cài → mở SettingsModal ở mục Trình duyệt. Nút nhỏ mở DevTools chỉ khi !app.isPackaged (SPEC 4.10) — thêm IPC window:toggleDevTools chỉ đăng ký ở dev.
5. Chuyển nút toggle theme ở sidebar footer: giữ nút (tiện) nhưng đồng bộ với SettingsModal.
6. Tự kiểm tra lại browser khi cửa sổ app được focus lại sau ≥ 60s không focus (người dùng có thể vừa cài Cốc Cốc).

Kiểm tra (ghi kết quả từng dòng): mở app lần 2 → focus cửa sổ cũ, không mở cửa sổ mới (và log của instance 2 không có dòng "DB ready"); đổi kích thước, tắt, mở lại → giữ nguyên; Settings hiển thị đúng; "Kiểm tra lại" sau khi cài/gỡ browser cập nhật sidebar + status bar; typecheck + build pass.
Trường hợp lỗi/biên bắt buộc thử:
- Maximize → tắt app → mở lại: vẫn maximize; restore ra đúng kích thước thường trước đó.
- Sửa tay window.bounds trong DB thành {"x":99999,"y":99999,...} hoặc chuỗi rác → app mở giữa màn hình, không crash.
- Mở Settings khi có ≥ 3 profile đã dùng (thư mục lớn) → UI không đơ trong lúc "Đang tính…"; đóng modal giữa chừng không lỗi.
- App thu nhỏ xuống taskbar, mở app lần 2 → cửa sổ được restore.

Kết thúc: PROGRESS.md, commit "feat(S17): settings, single instance, window state".
```
