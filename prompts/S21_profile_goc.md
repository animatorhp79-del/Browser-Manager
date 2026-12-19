# S21 — Hiện profile của trình duyệt gốc

```
LÁT S21: Hiện các profile có sẵn trong thư mục gốc của Chrome / Edge / Cốc Cốc, mở được từ app, có nhãn phân biệt. Kèm sửa lỗi ẩn danh của Edge.

Đọc: REVIEW.md D16, D17 (quyết định của lát này), D7, C9. AGENTS.md 4b, 4c. UI_SPEC.md 5.9, 5.13, 6.1.
Code: src/main/services/browser-launcher.ts, profile-service.ts, browser-detector.ts, src/main/db/migrations.ts, src/main/ipc/index.ts, src/shared/{types,ipc,errors,validation}.ts, src/preload/index.ts, src/renderer/src/stores/{useProfileStore,useUIStore}.ts, components/profile/*, components/layout/{Header,Sidebar}.tsx.

TỪ DÙNG: "profile App" = profile do app tạo (bảng profiles). "Profile gốc" = profile nằm trong thư mục mặc định của trình duyệt.

⚠ AN TOÀN DỮ LIỆU — quan trọng nhất của lát:
- Thư mục gốc là dữ liệu thật của người dùng. App CHỈ ĐỌC đúng 1 file ở đó: `Local State`. KHÔNG ghi, xoá, đổi tên, sao chép bất cứ gì (kể cả `lockfile`, `Preferences`).
- Profile gốc KHÔNG BAO GIỜ nằm trong bảng `profiles` và KHÔNG đi qua launchProfile / closeProfile / deleteProfile / updateProfile / runtime-registry / process-monitor. Các hàm đó ghi Preferences, xoá lockfile, taskkill.
- Từ Local State chỉ lấy tên thư mục + `name`. KHÔNG đọc ra, gửi sang renderer, hay ghi log email/tên tài khoản (`user_name`, `gaia_name`, `gaia_id`…). Log chỉ ghi số lượng.

⚠ KHI KIỂM TRA: KHÔNG gọi mở profile gốc thành công từ script. Không có --user-data-dir thì trình duyệt THẬT của người dùng sẽ mở, và tên thư mục lạ sẽ làm nó tạo profile mới trong dữ liệu thật. Script chỉ thử các ca bị từ chối trước khi spawn.

Việc cần làm:

0. Sửa ẩn danh Edge (REVIEW D17), commit RIÊNG trước: "fix(S21): Edge mở riêng tư thật bằng --inprivate".
   - Thêm hàm dùng chung `privateSwitch(browserId)`: edge → '--inprivate', còn lại → '--incognito'. buildArgs của launchProfile dùng hàm này.
   - scripts/dev/s21-private.mjs: với cả 3 trình duyệt, user-data-dir TẠM, server 127.0.0.1 tự dựng: mở cửa sổ riêng tư tới trang đặt cookie, rồi mở cửa sổ thường cùng user-data-dir tới trang đọc cookie → cửa sổ thường KHÔNG được thấy cookie. Cờ lấy từ chính hàm privateSwitch, không chép tay. Chạy 3 trình duyệt song song; đóng và xoá thư mục tạm trong finally.
   - Sửa ghi chú mục 9 của ACCEPTANCE.md: trước đây chỉ xem dòng lệnh nên không thấy Edge sai.

1. DB — migration2 (KHÔNG sửa migration1): bảng native_profiles(browser_id TEXT NOT NULL, dir_name TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', last_launched_at TEXT, PRIMARY KEY (browser_id, dir_name)). Chỉ lưu ghi chú và lần mở cuối; tên và danh sách luôn đọc từ trình duyệt. Repo riêng native-profiles.repo.ts (upsert). Profile tạm không thấy trong danh sách → KHÔNG xoá dòng.

2. Shared:
   - NativeProfile { browserId; dirName; name; notes; lastLaunchedAt: string | null }
   - NativeProfileList { profiles: NativeProfile[]; unreadable: BrowserId[] }
   - ErrorCode mới NATIVE_PROFILE_NOT_FOUND: "Không tìm thấy profile này trong trình duyệt. Có thể nó đã bị xoá."
   - IPC: profiles:list-native (), profiles:launch-native ({browserId, dirName, incognito}), profiles:update-native-notes ({browserId, dirName, notes}). Input là unknown, kiểm trong validation.ts; ghi chú ≤ 500 ký tự như profile App.
   - Hàm thuần parseLocalState(text) → Array<{dirName, name}> đặt ở src/shared/native-profiles.ts để script gọi với dữ liệu giả.

3. src/main/services/native-profile-service.ts
   - Thư mục gốc, tính từ process.env.LOCALAPPDATA: chrome → Google\Chrome\User Data; edge → Microsoft\Edge\User Data; coccoc → CocCoc\Browser\User Data.
   - Đọc profile.info_cache (key = tên thư mục, value.name = tên hiển thị; thiếu/rỗng → dùng tên thư mục). Bỏ: "System Profile", "Guest Profile", is_ephemeral = true, key không phải tên thư mục đơn (khác basename của chính nó, '.', '..', có / \ :), thư mục không tồn tại.
   - Không có Local State → không có profile, không phải lỗi. Đọc/parse lỗi → thử lại 2 lần cách 200ms (trình duyệt có thể đang ghi), vẫn lỗi → đưa browserId vào `unreadable`; 2 trình duyệt kia vẫn hiện.
   - Thứ tự: Chrome → Edge → Cốc Cốc; trong mỗi loại: Default trước, rồi Profile N theo SỐ (Profile 2 trước Profile 10).
   - launchNative: đọc lại Local State ngay lúc mở; dirName phải trùng khớp chính xác 1 mục trong danh sách vừa đọc → không thì NATIVE_PROFILE_NOT_FOUND, KHÔNG spawn (tên lạ sẽ làm trình duyệt tự tạo profile mới — đã đo). Trình duyệt chưa cài → BROWSER_NOT_INSTALLED.
     Args đúng bằng: [`--profile-directory=${dirName}`] + privateSwitch(browserId) nếu ẩn danh. KHÔNG --user-data-dir, KHÔNG proxy, KHÔNG cờ nào khác. Dùng lại spawnBrowser (export ra, đã có lọc __COMPAT_LAYER).
     Process con thoát mã 0 sau ~0,1 giây là BÌNH THƯỜNG khi trình duyệt đang mở sẵn (nó chuyển yêu cầu cho tiến trình chính) → không báo lỗi, không attach registry. Thành công → ghi last_launched_at.
     Chặn gọi lần 2 trong lúc lần 1 của cùng profile chưa xong.

4. Renderer:
   - useNativeProfileStore: load khi khởi động, khi nhận event browsers:updated, và khi cửa sổ app được focus lại (window 'focus' ở renderer; chỉ đọc 3 file nhỏ, lượt trước chưa xong thì bỏ qua). Không chỉ dựa vào browsers:updated: S17 chỉ phát sau ≥ 60s mất focus. Không thêm watcher hay polling, nạp lại không nháy skeleton. Lỗi phần này không được làm hỏng danh sách profile App. `unreadable` khác rỗng → 1 toast cảnh báo cho mỗi lần tình trạng đổi, không lặp mỗi lần focus.
   - Nhãn Badge trên MỌI thẻ: "App" (accent) / "Trình duyệt gốc" (info).
   - NativeProfileCard riêng (không nhét if vào ProfileCard), cùng kích thước và kiểu: icon, tên, tên trình duyệt, nhãn, ghi chú; dòng proxy thay bằng icon khoá + "Proxy: dùng tiện ích trong trình duyệt". Nút Mở, nút Chi tiết. KHÔNG có nút Đóng, nút Xoá, chấm trạng thái. Shift+bấm Mở = mở ngay cửa sổ thường. Trình duyệt chưa cài → nút Mở khoá (C9).
   - NativeLaunchModal 440px: chọn Ẩn danh; không có ô chặn vị trí và proxy.
   - NativeProfileModal (Chi tiết): sửa ghi chú; tên chỉ xem + "Đổi tên trong trình duyệt"; mục Proxy và Chặn vị trí hiện ở dạng khoá, kèm AlertBanner info nêu đủ ý:
     • Mọi profile gốc của một trình duyệt chạy chung một tiến trình nên app không gán proxy riêng được.
     • Cần proxy: cài tiện ích quản lý proxy từ cửa hàng tiện ích ngay trong profile đó, hoặc tạo profile App để dùng proxy của app.
     • Lưu ý: tiện ích có thể không chặn lộ IP thật qua WebRTC, và thường không chạy trong cửa sổ ẩn danh nếu chưa được cho phép.
     • Chặn vị trí: bật trong cài đặt quyền trang web của trình duyệt.
     KHÔNG nêu tên một tiện ích cụ thể.
   - Header: thêm SegmentedControl nguồn "Mọi nguồn" / "App" / "Trình duyệt gốc" (sourceFilter trong useUIStore, clearFilters đặt lại cả nó).
     App không biết profile gốc đang mở hay không → lọc "Đang mở"/"Đã đóng" chỉ hiện profile App. Chọn nguồn "Trình duyệt gốc" thì đặt trạng thái về "Tất cả" và khoá bộ lọc trạng thái kèm title giải thích.
   - Lưới: profile App trước, profile gốc sau. Tìm kiếm theo tên + ghi chú qua matchesSearch. Số đếm ở Sidebar và Header tính cả 2 loại. Chưa có profile App nhưng có profile gốc → hiện lưới, không hiện "Chưa có profile nào".
   - "Tạo profile" giữ nguyên: chỉ tạo profile App. Tạo ở thư mục gốc là việc của S22, KHÔNG làm và không đặt nút chờ.

Kiểm tra (script scripts/dev/s21-check.mjs; chạy app build với userData tạm VÀ biến LOCALAPPDATA trỏ tới thư mục tạm chứa Local State giả):
- parseLocalState: bình thường; tên có dấu; thiếu name; info_cache thiếu; JSON hỏng; key "..", "a\\b", "System Profile"; is_ephemeral; thứ tự Profile 2 / Profile 10.
- Danh sách giả 3 trình duyệt hiện đúng, nhãn đúng, số đếm đúng; kết quả IPC và DOM không chứa email giả đặt trong Local State; app.log cũng không.
- Local State của 1 trình duyệt hỏng → 2 loại kia và profile App vẫn hiện, có đúng 1 toast dù focus lại nhiều lần.
- launch-native với dirName lạ, "..\\x", sai kiểu, browserId sai → đúng mã lỗi và KHÔNG có process trình duyệt mới.
- Gọi profiles:delete / close / launch / update với id kiểu "chrome:Default" → PROFILE_NOT_FOUND.
- Chụp size + mtime toàn bộ cây thư mục gốc GIẢ trước và sau khi chạy hết script → không đổi.
- Ghi chú lưu được, mở lại app vẫn còn; 501 ký tự → VALIDATION_ERROR {field:'notes'}.
- Nâng cấp DB: mở DB user_version=1 có sẵn profile + proxy → lên 2, dữ liệu cũ còn nguyên.
- 0 profile App + có profile gốc; không có thư mục gốc nào; lọc nguồn × trạng thái × tìm kiếm; "Xoá bộ lọc" đưa hết về mặc định.
- Dark + light, cửa sổ 960x600: Header không vỡ khi có 2 bộ lọc. Chụp ảnh và tự xem.
- s21-private.mjs, s14-check, s15-check, s16-review vẫn đạt. Chạy lần lượt các script có mở trình duyệt, không chạy chồng nhau. typecheck + build + ESLint đạt.

CHƯA KIỂM CHỨNG — cần người dùng (ghi đúng như vậy vào PROGRESS.md, kèm các bước):
1. Trình duyệt gốc đang TẮT: bấm Mở 1 profile gốc → đúng profile, vẫn còn đăng nhập.
2. Trình duyệt gốc đang MỞ profile khác: bấm Mở → thêm cửa sổ đúng profile, cửa sổ cũ không bị ảnh hưởng.
3. Mở ẩn danh với cả Chrome, Edge, Cốc Cốc.
4. Đổi tên profile trong trình duyệt rồi quay lại app → tên mới.

Không làm: tạo / xoá / đổi tên / đóng profile gốc, trạng thái đang mở của profile gốc, sao chép hay nhập dữ liệu, gán proxy, đổi phiên bản app, npm run dist.

Kết thúc: PROGRESS.md (đánh dấu S21, bàn giao), commit "feat(S21): hiện profile của trình duyệt gốc".
```
