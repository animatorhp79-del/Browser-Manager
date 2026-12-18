# S14 — Launcher (proxy không auth) + LaunchModal

```
LÁT S14: Mở trình duyệt theo profile. CHƯA xử lý proxy có user/pass (S16) và CHƯA có polling (S15).

Đọc: SPEC.md 6.3, 4.7, 11 (ghi chú 2, 3, 4). REVIEW.md A1 (D1 — KHÔNG extension), A5, E1. src/main/services/prefs-manager.ts, proxy-service.ts.

⚠ SPEC SAI / bẫy (làm theo prompt này, không theo code mẫu SPEC 6.3):
- SPEC ghi geolocation = 0 khi không chặn → SAI, dùng D5 (xoá key).
- SPEC load extension cho proxy auth → SAI, D1 (S16 làm forwarder).
- KHÔNG tự thêm dấu nháy quanh đường dẫn trong args (`--user-data-dir=${dir}` là đủ, Node tự quote khi có dấu cách). Thêm nháy tay sẽ thành `""C:\...""` và S15 không nhận diện được.
- Chỉ ghi Preferences khi profile KHÔNG chạy (Chrome ghi đè Preferences khi thoát).

Việc cần làm:
1. src/main/services/runtime-registry.ts (bộ nhớ trong main, nguồn sự thật tạm thời cho trạng thái chạy — S15 sẽ mở rộng):
   - Map profileId → { pid, startedAt, child?: ChildProcess }.
   - attach(profileId, pid, child), detach(profileId), isRunning(profileId), get(profileId), all().
   - EventEmitter phát 'changed' { profileId, running, pid }.
   - Đăng ký isRunning vào profile-service (thay cho hàm mặc định false của S09).
2. src/main/services/browser-launcher.ts: launchProfile(opts: LaunchOptions): Promise<{ pid }>
   - Load profile, browser (BROWSER_NOT_INSTALLED nếu chưa cài hoặc exe không còn tồn tại — kiểm tra fs.existsSync), PROFILE_ALREADY_RUNNING nếu registry báo chạy.
   - Một lần mergePreferences: geolocation theo D5 + `profile.exit_type = "Normal"`, `profile.exited_cleanly = true` (REVIEW D14 — tránh hộp thoại "Khôi phục trang" sau khi bị đóng cưỡng bức).
   - Xoá `lockfile` sót trong userDataDir nếu có (bỏ qua lỗi EBUSY — nghĩa là thật sự đang chạy ngoài tầm theo dõi → throw PROFILE_ALREADY_RUNNING).
   - Args: --user-data-dir=<dir>, --profile-directory=Default, --no-first-run, --no-default-browser-check, --disable-features=ChromeWhatsNewUI, (incognito → --incognito).
   - Proxy: nếu proxy KHÔNG có username → --proxy-server=<type>://host:port và --proxy-bypass-list=<-loopback>, kèm `--force-webrtc-ip-handling-policy=disable_non_proxied_udp` (REVIEW D13 — chống lộ IP thật qua WebRTC). Nếu CÓ username → tạm thời throw AppError('PROXY_FORWARDER_FAILED', {reason:'Chưa hỗ trợ (S16)'}) — có comment TODO(S16). profile.proxyId trỏ tới proxy đã bị xoá → mở không proxy + log warn.
   - spawn(exePath, args, { detached: true, stdio: 'ignore', windowsHide: false }); child.unref(). Lỗi spawn (event 'error') hoặc không có pid → SPAWN_FAILED {err}.
   - child.on('exit') → registry.detach(profileId).
   - registry.attach, profiles.repo.setLastLaunched, emit event profile:launched {profileId, pid} (kiểm !isDestroyed).
   - Chặn bấm mở 2 lần liên tiếp: đánh dấu "đang mở" trong registry ngay đầu hàm (trước await), xong/lỗi thì gỡ → lần gọi thứ 2 trong lúc đang mở → PROFILE_ALREADY_RUNNING.
3. IPC: profiles:launch thật; profiles:statuses trả từ registry; registry 'changed' → gửi event profile:status-changed tới renderer.
4. Renderer:
   - components/profile/LaunchModal.tsx đúng UI_SPEC/mockup (width 440): InfoRow trình duyệt + proxy, AlertBanner nếu browser chưa cài (nút Mở ngay disabled), 2 CheckCard mặc định lấy từ profile, nút "Mở ngay" loading. Thành công → toast success "Profile "X" đã mở" + "Chrome • PID 1234 • Ẩn danh • Chặn vị trí". Lỗi → toastError, giữ modal.
   - Shift+click nút "Mở" trên card = mở ngay với tuỳ chọn mặc định, bỏ qua modal (ghi tooltip).
   - useProfileStore: load statuses khi khởi động + subscribe profile:status-changed → card đổi trạng thái realtime, status bar đếm đúng, filter Đang mở/Đã đóng chạy.

LƯU Ý QUAN TRỌNG cần ghi vào PROGRESS.md: trên Windows, child process từ spawn chính là process chrome.exe chính của user-data-dir đó, NHƯNG nếu exit gần như ngay lập tức (< 2s) thì có thể browser đã chuyển giao cho instance khác → ghi log cảnh báo. S15 sẽ xử lý chắc chắn bằng polling.

Kiểm tra trên máy thật (bắt buộc — AI không tự mở được browser thì ghi CHƯA KIỂM CHỨNG + bước test cho người dùng):
- Mở profile Chrome → cửa sổ Chrome mới, vào chrome://version thấy "Profile Path" nằm trong userData/profiles/chrome/<uuid>/Default.
- Mở 2 profile Chrome cùng lúc → 2 cửa sổ độc lập (đăng nhập 2 tài khoản Google khác nhau được).
- Incognito → cửa sổ ẩn danh thật.
- Chặn vị trí → chrome://settings/content/location hiển thị "Không cho phép".
- Proxy HTTP không auth → vào https://api.ipify.org thấy IP proxy.
- Edge chạy được. Cốc Cốc (nếu có máy cài) — GHI KẾT QUẢ vào PROGRESS.md (rủi ro E1).
- Đóng cửa sổ Chrome tay → card về trạng thái đóng (qua child exit).
- Proxy có WebRTC: vào https://browserleaks.com/webrtc → không thấy IP thật.
- Lỗi: đổi tạm exe_path trong DB thành file không tồn tại → BROWSER_NOT_INSTALLED, không spawn.
- Lỗi: bấm "Mở ngay" 2 lần thật nhanh → chỉ 1 cửa sổ, lần 2 báo PROFILE_ALREADY_RUNNING.
- Lỗi: mở profile → Task Manager kill cứng Chrome → mở lại profile → KHÔNG hiện hộp "Khôi phục trang", không báo "profile đang được dùng".
- Biên: đường dẫn userData có dấu cách (máy test thường có "Browser Manager" sẵn dấu cách) → chrome://version hiện đúng Profile Path.
- typecheck + build pass.

Kết thúc: PROGRESS.md, commit "feat(S14): browser launcher + launch modal".
```
