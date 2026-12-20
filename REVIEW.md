# REVIEW.md — Đánh giá SPEC & các quyết định ghi đè

> **Thứ tự ưu tiên tài liệu khi mâu thuẫn:** `REVIEW.md` (file này) > `UI_SPEC.md` (về giao diện) > `SPEC.md` (về kiến trúc/tính năng) > `browser_profile_manager.tsx` (mockup tham khảo).
> Mọi AI làm dự án **phải đọc file này trước** khi code. Nếu muốn đổi một quyết định → sửa file này trước, ghi lý do.

---

## A. LỖI NGHIÊM TRỌNG TRONG SPEC (bắt buộc làm khác SPEC)

### A1. Proxy có user/pass — KHÔNG dùng extension MV3
**SPEC 6.4 / 12.1 đề xuất:** ghi `config.json` vào `resources/proxy-extension/` rồi `--load-extension`.
**Vấn đề:**
1. Google Chrome bản chính thức (từ v137) **đã bỏ hỗ trợ cờ `--load-extension`** → extension không được nạp.
2. Chromium **không hỗ trợ xác thực SOCKS5** qua `onAuthRequired` → SOCKS5 có user/pass sẽ không bao giờ chạy.
3. Extension mặc định **không chạy trong cửa sổ ẩn danh** → incognito + proxy auth hỏng.
4. `app.getAppPath()` khi đóng gói nằm trong `app.asar` (chỉ đọc) → không ghi được `config.json`.
5. Một file `config.json` dùng chung → mở 2 profile cùng lúc với 2 proxy khác nhau sẽ ghi đè nhau.
6. `background.js` dùng `await` ở top-level → service worker MV3 không cho phép.

**QUYẾT ĐỊNH D1:** Dùng **local proxy forwarder** trong main process (thư viện `proxy-chain`):
- Với proxy có auth (bất kỳ loại nào), app mở 1 server HTTP proxy cục bộ `127.0.0.1:<port ngẫu nhiên>` không cần auth, chuyển tiếp lên upstream `type://user:pass@host:port`.
- Browser được launch với `--proxy-server=http://127.0.0.1:<port>`.
- Forwarder sống theo vòng đời profile: tạo khi launch, đóng khi process monitor báo profile đã tắt, và đóng tất cả khi app thoát.
- Proxy không auth → truyền thẳng `--proxy-server=type://host:port` như SPEC.
- **Bỏ hoàn toàn** thư mục `resources/proxy-extension/`.

### A2. FTS5 schema sai
`profiles_fts` khai báo `content='profiles'` nhưng có cột `profile_id` không tồn tại trong bảng `profiles` → lỗi "no such column" khi truy vấn/xoá.
**QUYẾT ĐỊNH D2:** **Bỏ FTS5 và các trigger.** ~~Tìm kiếm dùng `LIKE`~~ → *(sửa sau review S04)* **không dùng `LIKE`**: SQLite `LIKE` chỉ bỏ qua hoa/thường với ASCII ("ấn độ" không khớp "Ấn Độ") và coi `%` `_` là ký tự đại diện. Tìm kiếm lọc bằng JS qua `src/shared/search.ts` (`matchesSearch`: bỏ dấu, đ→d, không phân biệt hoa thường) — dùng cả ở main lẫn renderer.

### A3. Regex đọc `--user-data-dir` sai khi đường dẫn có dấu cách
SPEC dùng `--user-data-dir="?([^"\s]+)"?` → hỏng với `C:\Users\Nguyen Van A\...`.
Ngoài ra mỗi Chrome có hàng chục process con (renderer, gpu…) cùng mang `--user-data-dir`.
**QUYẾT ĐỊNH D3:**
- Regex: `/--user-data-dir=(?:"([^"]+)"|(\S+))/`.
- Chỉ tính process **không có** `--type=` trong CommandLine (process chính).
- So sánh đường dẫn đã `path.normalize` + `toLowerCase()`.

### A4. Đóng profile bằng `process.kill(pid,'SIGTERM')`
Trên Windows SIGTERM = kill cứng → mất session/cookie chưa ghi, Chrome báo "khôi phục trang".
**QUYẾT ĐỊNH D4:** ~~`taskkill /PID <pid> /T`~~ → *(sửa sau review S14, đã đo trên Chrome 159/Edge 159/Cốc Cốc 156)* `taskkill /PID <pid>` (**KHÔNG `/T`**, không `/F`; gửi WM_CLOSE → đóng êm, thường < 2s) → sau 2,5s còn sống thì gửi lại 1 lần (khi đo, thỉnh thoảng lần gửi đầu trả về 0 nhưng trình duyệt không đóng, chưa rõ nguyên nhân) → hết 5s còn sống mới `taskkill /PID <pid> /T /F`.
Lý do bỏ `/T`: process con không có cửa sổ nên taskkill không `/F` báo lỗi (mã 128) và KHÔNG gửi lệnh đóng cho process chính → lần nào cũng rơi xuống `/F`, mất session/cookie chưa ghi.

### A5. Giá trị geolocation = 0
Chromium: 1 = Allow, 2 = Block, 3 = Ask. Giá trị 0 không hợp lệ.
**QUYẾT ĐỊNH D5:** Khi `blockLocation = true` → set `2`. Khi `false` → **xoá key** `geolocation` khỏi `default_content_setting_values` (trở về mặc định "Ask"). Luôn **merge** Preferences, không ghi đè.

### A6. Thư viện thừa/thiếu
- `ps-list` không lấy được CommandLine trên Windows → **bỏ**, dùng PowerShell `Get-CimInstance`.
- `node-fetch` + `https-proxy-agent` không hỗ trợ SOCKS → **D6:** dùng `undici` (`ProxyAgent`) cho http/https và `socks-proxy-agent` + `node:http` cho socks4/5. (Hoặc đơn giản hơn: test qua chính `proxy-chain` forwarder — chấp nhận được.)
- `api.ipify.org` không trả quốc gia → dùng `http://ip-api.com/json?fields=status,query,countryCode` (free, 45 req/phút), fallback `https://api.ipify.org?format=json`.
- Thêm: `proxy-chain`, `socks-proxy-agent`, `undici`, `electron-store` *không cần* (lưu settings trong SQLite bảng `settings`).

### A7. Mật khẩu proxy lọt sang renderer
**QUYẾT ĐỊNH D7:** Renderer **không bao giờ** nhận password đã giải mã. Kiểu `Proxy` gửi sang renderer có `hasPassword: boolean`. Khi sửa proxy: password rỗng = giữ nguyên; có giá trị = thay mới; có nút "Xoá mật khẩu" riêng.

### A8. Bổ sung sau review S01–S04 (áp dụng cho các lát còn lại)
- **D8 — Thời gian:** SPEC §5 dùng `datetime('now')` → JS hiểu thành giờ địa phương, lệch 7 tiếng. Chốt: ISO UTC có `Z` ở mọi nơi (AGENTS 4b.1).
- **D9 — Mã hoá output process con:** PowerShell/reg trả output theo code page của Windows → đường dẫn có dấu (`C:\Users\Phúc`) bị vỡ. Chốt: dùng PowerShell với `[Console]::OutputEncoding=UTF8` + `ConvertTo-Json`; KHÔNG dùng `reg.exe` (nhãn "(Default)" còn bị dịch theo ngôn ngữ Windows).
- **D10 — Theme không nháy:** CSP hiện có (`script-src 'self'`) chặn script inline nên cách "script inline đọc localStorage" của prompt S07 cũ không chạy. Chốt: main đọc theme từ DB trước khi tạo cửa sổ → `backgroundColor` đúng theme + truyền `--bm-theme=<theme>` qua `webPreferences.additionalArguments`; preload expose `window.api.initialTheme` (đồng bộ); `main.tsx` set `data-theme` trước khi render.
- **D11 — ID:** dùng `crypto.randomUUID()` (có sẵn trong Node) thay thư viện `uuid` (uuid@14 chỉ có ESM, main build ra CommonJS). Gỡ `uuid` khỏi dependencies ở S09.
- **D12 — Kết quả test proxy:** `ProxyTestResult.error` là **mã** (`REFUSED` | `TIMEOUT` | `AUTH_FAILED` | `NOT_FOUND` | `SOCKS_AUTH_FAILED` | `BAD_RESPONSE` | `OTHER`) + `detail?: string` (thông báo gốc, để log/tooltip). Renderer map mã sang tiếng Việt (AGENTS 4b.4).
- **D13 — Chống lộ IP thật qua WebRTC khi dùng proxy:** profile có proxy → thêm `--webrtc-ip-handling-policy=disable_non_proxied_udp` (sửa ở S20: tên cũ `--force-webrtc-…` bị Chrome/Edge/Cốc Cốc bỏ qua, IP thật vẫn lộ). Không có proxy → không thêm.
- **D14 — Tránh hộp thoại "Khôi phục trang" sau khi đóng cưỡng bức (`/F`):** trước mỗi lần launch, merge Preferences `profile.exit_type = "Normal"`, `profile.exited_cleanly = true`.
- **D16 — Profile gốc của trình duyệt (người dùng yêu cầu sau S20, làm ở S21):** app hiện cả profile trong thư mục mặc định của Chrome/Edge/Cốc Cốc, có nhãn "Trình duyệt gốc" / "App". App chỉ ĐỌC `Local State`, không ghi gì vào thư mục gốc; profile gốc không nằm trong bảng `profiles`. Các profile gốc của một trình duyệt chạy chung một tiến trình (đo trên cả 3 trình duyệt, 2026-12-19: lệnh mở lần 2 thoát sau 0,1–0,2 giây và `--proxy-server` thêm vào bị bỏ qua không báo, dễ lộ IP thật) → khoá proxy, chặn vị trí, Đóng, Xoá, Đổi tên với profile gốc; gợi ý dùng tiện ích proxy. `--profile-directory` trỏ tới thư mục chưa có thì trình duyệt TỰ TẠO profile → phải kiểm tên trong `Local State` trước khi mở. Không sao chép profile gốc sang app: đã thử với 1 profile Chrome, cookie đăng nhập bị Chrome bỏ hết.
- **D18 — Trạng thái của profile gốc (người dùng yêu cầu 2026-12-20, bổ sung D16):** lọc trạng thái và số "đang mở" tính cả profile gốc; không dùng runtime-registry. Cách nhận biết: xem D20 (bản đầu đọc `last_active_profiles` trong `Local State`, đã bỏ vì trễ ~10 giây và không thấy cửa sổ ẩn danh).
- **D20 — Đóng profile gốc (người dùng yêu cầu 2026-12-20, ghi đè phần khoá Đóng của D16):** các profile gốc chung một tiến trình nhưng mỗi cửa sổ có AppUserModelID chứa tên thư mục profile (đo trên cả 3 trình duyệt, kể cả ẩn danh và ứng dụng web: `Chrome.UserData.Profile4`; `Default` thì không có đuôi). Đang mở = có ít nhất 1 cửa sổ của profile đó. Đóng = gửi WM_CLOSE tới đúng các cửa sổ của profile đó, KHÔNG BAO GIỜ kill tiến trình; còn cửa sổ (trình duyệt đang hỏi) → `NATIVE_CLOSE_PENDING`. Xoá, Đổi tên, proxy, chặn vị trí vẫn khoá.
- **D21 — Hiện Gmail đã đăng nhập (người dùng đồng ý 2026-12-20, ghi đè phần cấm đọc email của D16):** app đọc `Preferences` của profile Chrome (gốc và App), CHỈ lấy email từ `gaia_cookie.last_list_accounts_binary_data` (bỏ tài khoản có cờ đã đăng xuất) và `account_info`. Email chỉ để hiển thị: không ghi DB, không ghi log, không gửi ra mạng, không đọc cookie/mật khẩu, không ghi gì vào thư mục gốc. Edge và Cốc Cốc: các trường này là tài khoản Microsoft/Cốc Cốc, không phải Google → ghi rõ "không cho biết Gmail". Có nút ẩn email, nhớ trong cài đặt `hideEmails`.
- **D19 — Nút "Mở" màu trơn (người dùng yêu cầu, ghi đè UI_SPEC 5.1 cho riêng nút này):** profile App dùng `--accent-fill`, profile gốc dùng `--info-fill`, cùng tông với nhãn trên thẻ, đậm hơn một chút để chữ trắng dễ đọc. Nút khác giữ gradient.
- **D17 — Ẩn danh trên Edge phải dùng `--inprivate`** (ghi đè SPEC 6.3): Edge bỏ qua `--incognito`, mở cửa sổ THƯỜNG và giữ cookie (đo 2026-12-19). Chrome và Cốc Cốc dùng `--incognito`. Bản ≤ 1.0.1 bị lỗi này, sửa ở S21.
- **D15 — Double-click title bar:** vùng `-webkit-app-region: drag` trên Windows tự xử lý double-click = maximize/restore. KHÔNG tự gắn `onDoubleClick` (sẽ bật/tắt 2 lần).

---

## B. MÂU THUẪN GIỮA CÁC TÀI LIỆU (đã chốt)

| # | Mâu thuẫn | Chốt |
|---|---|---|
| B1 | Preload: `src/preload/preload.ts` (SPEC §2) vs `src/preload/index.ts` (SPEC §7) | `src/preload/index.ts` (mặc định electron-vite) |
| B2 | Typography: SPEC (sm 13 / base 14) vs UI_SPEC (sm 12 / base 13) | **UI_SPEC** |
| B3 | Empty state icon "1024px" (SPEC §4.11) | **40px trong khung 80px** (UI_SPEC 5.17) |
| B4 | Nút card khi đang chạy: "Đang mở" (SPEC 12.2) vs "Đóng" (UI_SPEC) | **"Đóng"**, icon `Square`, variant danger |
| B5 | Class Tailwind `bg-[--x]` (SPEC) vs `bg-[var(--x)]` (UI_SPEC) | **`bg-[var(--x)]`** |
| B6 | Modal Launch 420px (SPEC) vs 440px (UI_SPEC) | **440px** |
| B7 | Proxy modal: list 300px (SPEC) vs 240px (UI_SPEC) | **240px**, modal 720px |
| B8 | Status bar "3 profiles đang mở" (lai tiếng Anh) | **"3 profile đang mở"** — tiếng Việt không thêm "s" |
| B9 | Prefix IPC chỉ có `browsers/profiles/proxies/app` nhưng title bar cần min/max/close | Thêm prefix **`window:*`** |
| B10 | i18n "có hỗ trợ" nhưng không có spec | v1 **chỉ tiếng Việt**, gom chuỗi vào `src/renderer/lib/strings.ts` để sau này dễ i18n |
| B11 | UI_SPEC dùng `shadow-[var(--shadow-*)]` | **`shadow-sm` / `shadow-md` / `shadow-lg` / `shadow-glow`** (đã khai báo trong tailwind.config.js). Tailwind 3 hiểu `shadow-[var(--x)]` là màu bóng → không có bóng |
| B12 | UI_SPEC dùng `bg-[var(--x)]/25`, `border-[var(--x)]/40` | **`bg-[color-mix(in_srgb,var(--x)_25%,transparent)]`** (tương tự cho border). Tailwind 3 không sinh CSS cho `[var(--x)]/N` |
| B13 | Recipe UI_SPEC dùng `rounded-lg/xl/2xl` theo số mặc định Tailwind, lệch token mục 2.5 | Theo token: badge **`rounded-sm`** (6), nút/ô nhập/item/thẻ chọn **`rounded-md`** (10), card/panel **`rounded-lg`** (14), modal **`rounded-xl`** (20). KHÔNG dùng `rounded-2xl` |
| B14 | UI_SPEC 2.7/5.12: toast `z-40`, modal `z-50` | Toast **`z-60`**: lỗi xảy ra khi đang mở modal (lưu form, test proxy) phải đọc và đóng được, không nằm dưới lớp mờ |

---

## C. THIẾU SÓT CẦN BỔ SUNG (đã chốt)

| # | Thiếu | Chốt |
|---|---|---|
| C1 | Xoá profile không có xác nhận (mockup xoá luôn) | Dialog xác nhận `ConfirmDialog` (danger) — hiển thị tên profile, cảnh báo xoá cả dữ liệu trình duyệt |
| C2 | Không có migration DB | Dùng `PRAGMA user_version`; mỗi migration là 1 hàm trong `src/main/db/migrations.ts` |
| C3 | Không lưu settings (theme…) | Bảng `settings(key TEXT PRIMARY KEY, value TEXT)` |
| C4 | Mở app 2 lần | `app.requestSingleInstanceLock()` → focus cửa sổ cũ |
| C5 | Thoát app khi còn profile chạy | Browser vẫn chạy tiếp (detached). Forwarder proxy auth **bị đóng** → hiện dialog cảnh báo: "Có N profile dùng proxy xác thực đang mở, thoát app sẽ làm mất kết nối proxy. Vẫn thoát?" |
| C6 | Mở lại app khi browser còn chạy (mồ côi) | Polling phát hiện → đánh dấu running. Nếu profile đó dùng proxy auth → toast warning "Proxy xác thực đã ngắt, hãy mở lại profile" |
| C7 | better-sqlite3 là native module | `postinstall: electron-builder install-app-deps`; khi đóng gói `asarUnpack: **/*.node` |
| C8 | Validate input | Tên 1–80 ký tự, ghi chú ≤ 500, port 1–65535, host không rỗng/không có khoảng trắng. Validate ở **cả main** (nguồn sự thật) lẫn renderer |
| C9 | Browser bị gỡ sau khi tạo profile | Card vẫn hiện, nút Mở disable + tooltip; LaunchModal hiện AlertBanner |
| C10 | Lỗi IPC không có cấu trúc | Main ném `AppError(code, params)`; handler bọc trả `{ ok:false, error:{code,params} }`; preload unwrap và throw lại; renderer map sang tiếng Việt qua `errorMessage(code, params)` |
| C11 | Không có cách bàn giao giữa các phiên AI | `PROGRESS.md` + `AGENTS.md` + commit git theo từng lát (xem `prompts/00_HUONG_DAN.md`) |

---

## D. NHỮNG GÌ SPEC LÀM TỐT (giữ nguyên)

- Tech stack hợp lý: Electron + electron-vite + React + Tailwind + Zustand + better-sqlite3.
- Context isolation ON, nodeIntegration OFF, preload + contextBridge.
- Mỗi profile 1 `user-data-dir` riêng → cách ly đúng.
- Mã hoá password bằng `safeStorage`.
- Xoá `lockfile` sót khi không có process.
- UI_SPEC rất chi tiết, có token + recipe + checklist → giữ làm chuẩn.
- Error code + message tiếng Việt (SPEC §9) → giữ, bổ sung thêm code mới bên dưới.

### Error code bổ sung
| Code | Message |
|---|---|
| `DIR_PERMISSION_DENIED` | "Không truy cập được thư mục. Hãy đóng chương trình đang dùng thư mục này rồi thử lại." *(ghi đè câu ở SPEC §9: nguyên nhân thường là file đang được chương trình khác mở, quyền Administrator không giúp được)* |
| `PROFILE_NOT_FOUND` | "Không tìm thấy profile." |
| `NATIVE_PROFILE_NOT_FOUND` | "Không tìm thấy profile này trong trình duyệt. Có thể nó đã bị xoá." (S21) |
| `NATIVE_LIST_UNREADABLE` | "Không đọc được danh sách profile của trình duyệt. Hãy thử lại sau." (thêm ở review S21) |
| `PROFILE_CLOSE_FAILED` | "Không đóng được trình duyệt. Hãy tự đóng cửa sổ trình duyệt đó." (thêm ở review S15) |
| `PROXY_NOT_FOUND` | "Không tìm thấy proxy." |
| `VALIDATION_ERROR` | "Dữ liệu không hợp lệ: {field}" |
| `PROXY_FORWARDER_FAILED` | "Không thể khởi tạo proxy xác thực: {reason}" |
| `ENCRYPTION_UNAVAILABLE` | "Hệ điều hành không hỗ trợ mã hoá an toàn, không thể lưu mật khẩu proxy." |
| `UNKNOWN` | "Đã xảy ra lỗi không xác định: {err}" |

---

## E. RỦI RO CẦN TEST SỚM

1. **Cốc Cốc** nhận `--user-data-dir` đúng không (test ngay lát S14).
2. **Edge** có thể tự bật "Startup boost" giữ process nền → process monitor phải lọc đúng theo user-data-dir.
3. **Polling PowerShell 3s** — đo CPU; nếu > 3% thì tăng lên 5s hoặc chỉ poll khi có ít nhất 1 profile đang chạy / app đang focus.
4. `proxy-chain` với upstream SOCKS5 có auth — test lát S16.
