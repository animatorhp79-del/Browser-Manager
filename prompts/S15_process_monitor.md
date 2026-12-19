# S15 — Process monitor + đóng profile + realtime

```
LÁT S15: Theo dõi trạng thái chạy chắc chắn (kể cả sau khi app khởi động lại) và đóng profile êm.

Đọc: SPEC.md 6.5, 6.3 (closeProfile). REVIEW.md A3 (D3), A4 (D4), C6, E2, E3. src/main/services/runtime-registry.ts, browser-launcher.ts.

Việc cần làm:
1. src/main/services/process-scanner.ts: scanBrowserProcesses(): Promise<Array<{ pid, name, userDataDir }>>
   - spawn('powershell.exe', ['-NoProfile','-NonInteractive','-Command', <script>], { windowsHide: true }), kill sau 4s nếu treo.
   - Script: `[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe' OR Name='browser.exe'" | Select-Object ProcessId,Name,CommandLine | ConvertTo-Json -Compress`
     ⚠ Dòng OutputEncoding là BẮT BUỘC (REVIEW D9): thiếu nó, đường dẫn kiểu C:\Users\Phúc\... bị vỡ dấu → không bao giờ khớp profile. Đọc stdout bằng Buffer rồi decode 'utf8'.
   - Xử lý ConvertTo-Json trả object đơn (không phải mảng) khi chỉ có 1 process, output rỗng, và CommandLine = null (process của user khác / quyền cao hơn).
   - Lọc: bỏ process có '--type=' trong CommandLine; regex D3 lấy user-data-dir; so sánh bằng path.resolve + bỏ dấu '\' cuối + toLowerCase (AGENTS 4b.5). browser.exe cũng là tên exe của trình duyệt khác (Yandex…) → chỉ khớp theo user-data-dir nằm trong thư mục profiles của app, không theo tên exe.
   - Không chạy song song 2 lần (nếu lần trước chưa xong thì bỏ qua lượt).
2. src/main/services/process-monitor.ts:
   - start(): poll mỗi 3s. Tối ưu: nếu không có profile nào đang chạy VÀ cửa sổ app không focus → giãn ra 10s.
   - Mỗi lượt: map userDataDir → profileId (cache từ DB, làm mới khi profile tạo/xoá).
     • Có process, registry chưa có → attach (profile mồ côi sau khi app restart) — pid lấy từ scan.
     • Registry có nhưng scan không thấy profile đó trong 2 lượt liên tiếp → detach (tránh nháy do PowerShell chậm).
     • Cập nhật pid nếu khác.
   - Kết hợp với child 'exit' từ launcher: khi child exit, KHÔNG detach ngay — chạy scan ngay lập tức để xác nhận (tránh trường hợp launcher process thoát nhưng browser vẫn chạy).
   - Khi detach → emit profile:closed {profileId} ngoài status-changed.
   - Chạy 1 lần scan ngay khi app khởi động (trước khi renderer hỏi statuses), để profile mồ côi hiện đúng.
3. closeProfile(profileId) trong browser-launcher.ts (D4): lấy pid → `taskkill /PID <pid>` (⚠ KHÔNG `/T`: có `/T` mà không `/F` thì taskkill báo lỗi 128 và không đóng gì cả — REVIEW D4 đã sửa) → sau 2,5s còn sống thì gửi lại 1 lần → poll tối đa 5s xem process còn không (dùng `process.kill(pid, 0)` bắt lỗi ESRCH, không parse output taskkill — output bị dịch theo ngôn ngữ Windows) → còn thì `taskkill /PID <pid> /T /F`. Không chạy → im lặng thành công. IPC profiles:close thật.
   - ⚠ PID có thể bị Windows tái sử dụng: trước khi taskkill, xác nhận lại pid đó vẫn là process của đúng user-data-dir (dùng kết quả scan mới nhất); không khớp → coi như đã đóng, KHÔNG kill.
4. Renderer:
   - Nút "Đóng" trên card gọi close (loading tới khi status-changed về running=false hoặc timeout 8s).
   - Subscribe profile:closed → toast info "Profile "X" đã đóng" (kể cả khi user tự tắt cửa sổ browser).
   - Không toast trùng khi chính user bấm Đóng (gộp trong 2s).
5. Vòng đời: monitor dừng hẳn (clearTimeout, kill PowerShell đang chạy) khi app quit — không giữ app sống.
6. Đo hiệu năng: log thời gian mỗi lượt scan (chỉ ở dev) và ghi vào PROGRESS.md số ms trung bình + CPU ước tính.

Kiểm tra trên máy thật (AI không tự làm được → ghi CHƯA KIỂM CHỨNG + bước test cho người dùng):
- Mở profile → dot xanh < 1s. Tắt cửa sổ browser bằng tay → dot xám < 5s + toast.
- Mở profile, TẮT app Browser Manager, mở lại app → profile vẫn hiện đang mở. Bấm Đóng → browser đóng êm (mở lại không bị hỏi "khôi phục trang").
- Đường dẫn userData có dấu cách (tạo user Windows có dấu cách hoặc tạm đổi app.setPath('userData') ở dev) → vẫn nhận đúng.
- Chrome cá nhân của bạn (không phải profile của app) đang mở KHÔNG bị nhận nhầm.
- Xoá profile đang chạy → lỗi PROFILE_IS_RUNNING.
- Edge: mở profile Edge rồi đóng cửa sổ → trong 5s phải về "đã đóng"; nếu Edge còn chạy nền (startup boost/background) → ghi lại hiện tượng vào PROGRESS.md (rủi ro E2), không tự kill.
- Đóng profile bằng nút "Đóng" → mở lại → không có hộp "Khôi phục trang".
- Script dev: gọi hàm parse với dữ liệu giả gồm (a) 1 object đơn, (b) mảng, (c) rỗng, (d) CommandLine null, (e) đường dẫn có dấu cách và có chữ "Phúc" → đều đúng.
- Tắt app → Task Manager không còn powershell.exe do app sinh ra.
- typecheck + build pass.

Kết thúc: PROGRESS.md, commit "feat(S15): process monitor + close profile".
```
