# S15 — Process monitor + đóng profile + realtime

```
LÁT S15: Theo dõi trạng thái chạy chắc chắn (kể cả sau khi app khởi động lại) và đóng profile êm.

Đọc: SPEC.md 6.5, 6.3 (closeProfile). REVIEW.md A3 (D3), A4 (D4), C6, E2, E3. src/main/services/runtime-registry.ts, browser-launcher.ts.

Việc cần làm:
1. src/main/services/process-scanner.ts: scanBrowserProcesses(): Promise<Array<{ pid, name, userDataDir }>>
   - spawn('powershell.exe', ['-NoProfile','-NonInteractive','-Command', <script>], { windowsHide: true }), kill sau 4s nếu treo.
   - Script: Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe' OR Name='browser.exe'" | Select-Object ProcessId,Name,CommandLine | ConvertTo-Json -Compress
   - Xử lý ConvertTo-Json trả object đơn (không phải mảng) khi chỉ có 1 process, và output rỗng.
   - Lọc: bỏ process có '--type=' trong CommandLine; regex D3 lấy user-data-dir; normalize + lowercase.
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
3. closeProfile(profileId) trong browser-launcher.ts (D4): lấy pid → `taskkill /PID <pid> /T` → poll tối đa 5s xem process còn không → còn thì `taskkill /PID <pid> /T /F`. Không chạy → im lặng thành công. IPC profiles:close thật.
4. Renderer:
   - Nút "Đóng" trên card gọi close (loading tới khi status-changed về running=false hoặc timeout 8s).
   - Subscribe profile:closed → toast info "Profile "X" đã đóng" (kể cả khi user tự tắt cửa sổ browser).
   - Không toast trùng khi chính user bấm Đóng (gộp trong 2s).
5. Đo hiệu năng: log thời gian mỗi lượt scan (chỉ ở dev) và ghi vào PROGRESS.md số ms trung bình + CPU ước tính.

Kiểm tra trên máy thật:
- Mở profile → dot xanh < 1s. Tắt cửa sổ browser bằng tay → dot xám < 5s + toast.
- Mở profile, TẮT app Browser Manager, mở lại app → profile vẫn hiện đang mở. Bấm Đóng → browser đóng êm (mở lại không bị hỏi "khôi phục trang").
- Đường dẫn userData có dấu cách (tạo user Windows có dấu cách hoặc tạm đổi app.setPath('userData') ở dev) → vẫn nhận đúng.
- Chrome cá nhân của bạn (không phải profile của app) đang mở KHÔNG bị nhận nhầm.
- Xoá profile đang chạy → lỗi PROFILE_IS_RUNNING.
- typecheck + build pass.

Kết thúc: PROGRESS.md, commit "feat(S15): process monitor + close profile".
```
