# S14 — Launcher (proxy không auth) + LaunchModal

```
LÁT S14: Mở trình duyệt theo profile. CHƯA xử lý proxy có user/pass (S16) và CHƯA có polling (S15).

Đọc: SPEC.md 6.3, 4.7, 11 (ghi chú 2, 3, 4). REVIEW.md A1 (D1 — KHÔNG extension), A5, E1. src/main/services/prefs-manager.ts, proxy-service.ts.

Việc cần làm:
1. src/main/services/runtime-registry.ts (bộ nhớ trong main, nguồn sự thật tạm thời cho trạng thái chạy — S15 sẽ mở rộng):
   - Map profileId → { pid, startedAt, child?: ChildProcess }.
   - attach(profileId, pid, child), detach(profileId), isRunning(profileId), get(profileId), all().
   - EventEmitter phát 'changed' { profileId, running, pid }.
   - Đăng ký isRunning vào profile-service (thay cho hàm mặc định false của S09).
2. src/main/services/browser-launcher.ts: launchProfile(opts: LaunchOptions): Promise<{ pid }>
   - Load profile, browser (BROWSER_NOT_INSTALLED nếu chưa cài hoặc exe không còn tồn tại — kiểm tra fs.existsSync), PROFILE_ALREADY_RUNNING nếu registry báo chạy.
   - setGeolocationBlocked(userDataDir, opts.blockLocation) (D5).
   - Xoá `lockfile` sót trong userDataDir nếu có (bỏ qua lỗi EBUSY — nghĩa là thật sự đang chạy ngoài tầm theo dõi → throw PROFILE_ALREADY_RUNNING).
   - Args: --user-data-dir=<dir>, --profile-directory=Default, --no-first-run, --no-default-browser-check, --disable-features=ChromeWhatsNewUI, (incognito → --incognito).
   - Proxy: nếu proxy KHÔNG có username → --proxy-server=<type>://host:port và --proxy-bypass-list=<-loopback>. Nếu CÓ username → tạm thời throw AppError('PROXY_FORWARDER_FAILED', {reason:'Chưa hỗ trợ (S16)'}) — có comment TODO(S16).
   - spawn(exePath, args, { detached: true, stdio: 'ignore', windowsHide: false }); child.unref(). Lỗi spawn (event 'error') hoặc không có pid → SPAWN_FAILED {err}.
   - child.on('exit') → registry.detach(profileId).
   - registry.attach, profiles.repo.setLastLaunched, emit event profile:launched {profileId, pid}.
3. IPC: profiles:launch thật; profiles:statuses trả từ registry; registry 'changed' → gửi event profile:status-changed tới renderer.
4. Renderer:
   - components/profile/LaunchModal.tsx đúng UI_SPEC/mockup (width 440): InfoRow trình duyệt + proxy, AlertBanner nếu browser chưa cài (nút Mở ngay disabled), 2 CheckCard mặc định lấy từ profile, nút "Mở ngay" loading. Thành công → toast success "Profile "X" đã mở" + "Chrome • PID 1234 • Ẩn danh • Chặn vị trí". Lỗi → toastError, giữ modal.
   - Shift+click nút "Mở" trên card = mở ngay với tuỳ chọn mặc định, bỏ qua modal (ghi tooltip).
   - useProfileStore: load statuses khi khởi động + subscribe profile:status-changed → card đổi trạng thái realtime, status bar đếm đúng, filter Đang mở/Đã đóng chạy.

LƯU Ý QUAN TRỌNG cần ghi vào PROGRESS.md: trên Windows, child process từ spawn chính là process chrome.exe chính của user-data-dir đó, NHƯNG nếu exit gần như ngay lập tức (< 2s) thì có thể browser đã chuyển giao cho instance khác → ghi log cảnh báo. S15 sẽ xử lý chắc chắn bằng polling.

Kiểm tra trên máy thật (bắt buộc):
- Mở profile Chrome → cửa sổ Chrome mới, vào chrome://version thấy "Profile Path" nằm trong userData/profiles/chrome/<uuid>/Default.
- Mở 2 profile Chrome cùng lúc → 2 cửa sổ độc lập (đăng nhập 2 tài khoản Google khác nhau được).
- Incognito → cửa sổ ẩn danh thật.
- Chặn vị trí → chrome://settings/content/location hiển thị "Không cho phép".
- Proxy HTTP không auth → vào https://api.ipify.org thấy IP proxy.
- Edge chạy được. Cốc Cốc (nếu có máy cài) — GHI KẾT QUẢ vào PROGRESS.md (rủi ro E1).
- Đóng cửa sổ Chrome tay → card về trạng thái đóng (qua child exit).
- typecheck + build pass.

Kết thúc: PROGRESS.md, commit "feat(S14): browser launcher + launch modal".
```
