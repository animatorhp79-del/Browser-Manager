# Browser Manager

Ứng dụng Windows quản lý profile trình duyệt (Chrome / Edge / Cốc Cốc): mỗi
profile có thư mục dữ liệu riêng, proxy riêng (HTTP/HTTPS/SOCKS4/SOCKS5, có
hoặc không có mật khẩu), mở ẩn danh, chặn vị trí và theo dõi trạng thái
đang mở/đã đóng theo thời gian thực.

## Yêu cầu hệ thống

- Windows 10 hoặc Windows 11 (64-bit).
- Ít nhất một trình duyệt Chrome, Edge hoặc Cốc Cốc đã cài trên máy.
- Không cần cài Node.js hay runtime nào khác.

## Cài đặt

1. Chạy file `browser-profile-manager-<phiên bản>-setup.exe`.
2. Bản cài chưa được ký số (code signing) nên Windows SmartScreen có thể hiện
   cảnh báo "Windows protected your PC" / "Unknown publisher". Bấm
   **More info** → **Run anyway** để tiếp tục cài.
3. Trang đầu của bộ cài là tiếng Anh: giữ **Only for me** (chỉ cài cho tài khoản
   hiện tại) rồi bấm **Tiến**.
4. Chọn thư mục cài (mặc định cài cho người dùng hiện tại, không cần quyền
   Administrator) rồi bấm nút cài đặt. Xong sẽ có lối tắt "Browser Manager" trên
   màn hình nền.

Cài bản mới đè lên bản cũ giữ nguyên toàn bộ profile và proxy đã lưu. Nếu app
đang mở, bộ cài sẽ đóng app; trình duyệt đang mở vẫn chạy tiếp, riêng profile
dùng proxy có mật khẩu sẽ mất kết nối proxy, cần đóng và mở lại. Gỡ cài
đặt cũng **không** xoá dữ liệu profile.

## Nơi lưu dữ liệu

Toàn bộ dữ liệu nằm trong `%APPDATA%\Browser Manager`:

- `browser-manager.db` — cơ sở dữ liệu profile/proxy (mật khẩu proxy được mã
  hoá bằng Windows DPAPI qua Electron safeStorage).
- `profiles\<trình duyệt>\<id>` — thư mục dữ liệu riêng của từng profile
  (cookie, lịch sử, đăng nhập…).
- `logs\app.log` — nhật ký ứng dụng.

Muốn sao lưu, đóng hết profile rồi sao chép cả thư mục trên. Lưu ý mật khẩu
proxy chỉ giải mã được trên cùng tài khoản Windows đã tạo nó.

## Build từ mã nguồn

Cần Node.js (bản LTS trở lên) trên Windows:

```powershell
npm install
npm run dev        # chạy bản phát triển
npm run typecheck  # kiểm tra kiểu
npm run build      # build main/preload/renderer vào out/
npm run dist       # đóng gói bộ cài NSIS vào release/<phiên bản>/
npm run icon       # tạo lại build/icon.ico từ SVG trong scripts/make-icon.mjs
```
