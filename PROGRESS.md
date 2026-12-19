# PROGRESS.md — Tiến độ & bàn giao

> AI cập nhật file này **sau mỗi lát**. Người dùng đổi tài khoản AI chỉ cần đưa prompt `prompts/00_BAT_DAU_PHIEN.md`.

## Trạng thái

| Lát | Tên | Trạng thái | Ngày | Ghi chú ngắn |
|---|---|---|---|---|
| S01 | Khởi tạo dự án electron-vite + git | [x] | 2026-12-18 | Electron 44.13.3, Node v26.13.1; typecheck+build pass |
| S02 | Tailwind + design tokens + helpers | [x] | 2026-12-18 | Tokens dark/light, globals, cn/strings, token preview; typecheck+build pass |
| S03 | Shared types + AppError + IPC wrapper | [x] | 2026-12-19 | Shared contract + alias @shared; typecheck+build pass |
| S04 | Database + migrations + repositories | [x] | 2026-12-19 | SQLite WAL, migration1, repos; DB thật đã tạo, typecheck+build pass |
| S05 | Browser detector + preload API + window controls | [x] | 2026-12-19 | Detector 3 browser thật, window.api đầy đủ, typecheck+build pass |
| S06 | UI primitives | [x] | 2026-12-19 | Đủ component ui + BrowserIcon + Storybook mini, modal chồng nhau; typecheck+build pass |
| S07 | App shell (TitleBar, Sidebar, Header, StatusBar) + stores | [ ] | | |
| S08 | Toast + ConfirmDialog + error mapper | [ ] | | |
| S09 | Profile service (main) + IPC | [ ] | | |
| S10 | Profile UI (grid, card, modal, filter, xoá) | [ ] | | |
| S11 | Proxy service (main) + mã hoá | [ ] | | |
| S12 | Test proxy | [ ] | | |
| S13 | Proxy UI (modal quản lý) | [ ] | | |
| S14 | Prefs manager + Launcher (proxy không auth) + LaunchModal | [ ] | | |
| S15 | Process monitor + đóng profile + realtime | [ ] | | |
| S16 | Proxy có xác thực qua local forwarder | [ ] | | |
| S17 | Settings, single-instance, thoát app | [ ] | | |
| S18 | Polish: motion, phím tắt, a11y, skeleton | [ ] | | |
| S19 | Đóng gói NSIS | [ ] | | |
| S20 | Nghiệm thu theo Acceptance Criteria | [ ] | | |

## Lệch spec đã chấp nhận
_(ghi lại mọi chỗ làm khác SPEC/UI_SPEC/REVIEW kèm lý do)_

- S01: dùng phiên bản mới thay cho SPEC mục 2 — Electron 44 (SPEC 30), React 19 (18.3), Vite 8 (5.2), framer-motion 15 (11), lucide-react 1.x (0.4), electron-builder 26 (24). Lý do: bản mới nhất tại thời điểm làm, Electron 30 đã hết hỗ trợ bảo mật. Đã kiểm: mọi icon mockup dùng đều có trong lucide 1.x; better-sqlite3 13 dùng prebuild N-API, chạy được trong Electron 44 không cần rebuild. Lát sau KHÔNG hạ phiên bản.

## Lỗi đã biết / nợ kỹ thuật

- ~~(S02) fontSize trong tailwind.config.js chưa kèm fontWeight: component tự thêm `font-semibold` cho text-xs / text-lg / text-xl / text-2xl theo UI_SPEC 2.3~~ — đã xử lý ở S06 (component ui tự thêm font-semibold; lát sau giữ quy ước này).
- (S02) `user-select: none` toàn cục: chữ mono người dùng cần copy (đường dẫn, PID, IP, host:port) phải thêm class `select-text` (lưu ý S10, S13, S15).
- ~~(S02) Focus ring toàn cục dùng box-shadow → thay bóng đổ riêng của phần tử khi focus~~ — đã xử lý ở S06: component tương tác dùng `focus-visible:ring-*` Tailwind (components/ui/focusRing.ts), ring cộng với var(--tw-shadow) nên Button primary không mất shadow-glow; đã kiểm tra dark + light.

## Ghi chú bàn giao (mới nhất ở trên cùng)

### S06 — UI primitives — 2026-12-19
- Đã làm: src/renderer/src/components/ui/ mỗi component 1 file — Button (primary/ghost/danger/link, sm/md, leftIcon, loading spinner+disabled+guard onClick, forwardRef), IconButton (label bắt buộc → title+aria-label, default/danger), Input (mono/leftIcon/error viền danger+text lỗi aria-describedby), Textarea (resize-none, counter n/max), Select native 5.4, Checkbox 5.5A + CheckCard 5.5B (button role=checkbox aria-checked), RadioCard generic role=radio + badge cảnh báo, Switch 5.7, SegmentedControl generic 5.14, Modal 5.8/7.2 (AnimatePresence, portal body, role=dialog aria-modal aria-labelledby useId, Esc/backdrop closeOnBackdrop, khoá scroll, focus phần tử đầu nội dung, trả focus khi đóng) + modal-stack.ts (chồng nhau: Esc/backdrop chỉ đóng modal trên cùng, khoá scroll bộ đếm, z-index tăng dần, focus trap Tab/Shift+Tab), Field/SectionLabel/InfoRow (mono → select-text)/AlertBanner danger|warning|info/Badge/ProxyBadge 5.11/StatusDot 5.10/EmptyState 5.17/Spinner/Skeleton; components/BrowserIcon.tsx SVG mockup + useId gradient Edge; App.tsx Storybook mini mọi component mọi trạng thái + đổi theme + min/max/close; chuỗi mới gom vào strings.ts (ui + storybook). Chỉ var(--token), không hex trong ui, không framer-motion cho hover, radius token.
- Nợ kỹ thuật đã gạch: font-semibold cho text-xs/lg/xl/2xl trong component; focus ring dùng focus-visible:ring-* (focusRing.ts) không mất shadow riêng, kiểm tra 2 theme.
- Cách kiểm tra: typecheck pass, build pass trên máy Phúc. Chạy app build thật + scripts/dev/s06-check.mjs qua CDP (electron --remote-debugging-port=9223): DOM đủ 29 button/3 checkbox/3 radio/2 switch/4 ProxyBadge/2 StatusDot/3 skeleton/7 browser SVG, gradient Edge 3 id không trùng, không button thiếu nhãn; Button loading disabled+aria-busy+spinner, click 3 lần onClick vẫn 0; Input error aria-invalid, viền rgb(239,68,68), text lỗi 128 ký tự wrap không tràn; Textarea gõ thật 27 ký tự qua CDP bị chặn ở 20/20 counter đúng; Checkbox/Switch/Radio đổi aria-checked đúng; Tab thật thấy focus-visible + box-shadow ring accent; modal A mở focus vào nút mở B, body overflow hidden; mở B chồng lên z 60→70 focus vào input B; Tab 8 lần + Shift+Tab focus không thoát B; Esc 1 đóng B (A còn, vẫn khoá scroll, focus trả nút mở B), Esc 2 đóng A (overflow trả rỗng, cuộn lại được, focus trả nút mở A); backdrop click đóng B trước A sau; theme light data-theme=light nền rgb(247,248,251) rồi trả dark. grep hex components/ui = 0, không console.log.
- Đã nhìn tận mắt: screenshot CDP dark + light + modal B chồng A (toàn trang dark) — component, màu, badge, alert, empty/skeleton, modal đều hiển thị đúng cả 2 theme.
- CHƯA KIỂM CHỨNG — cần người dùng: hover/active bằng chuột thật và cảm giác Tab/Enter/Space trên GUI trực tiếp (qua SSH chỉ kiểm chứng CDP + screenshot); Phúc mở npm run dev, rê chuột các nút, Tab qua trang, mở modal A→B rồi Esc 2 lần để xác nhận.
- Còn dở / cần lát sau biết: Storybook mini sẽ thay bằng App shell ở S07; ProxyBadge dùng palette Tailwind blue/purple/amber/emerald theo đúng UI_SPEC 5.11 (không hex); Modal focus phần tử đầu trong nội dung (bỏ qua nút đóng header); scripts/dev/s06-check.mjs là script kiểm tra tạm không vào build.
- Lỗi đã biết: không.
- Đã sửa theo review (REVIEW B11–B13, đọc trước khi chép recipe UI_SPEC):
  - Shadow: `shadow-[var(--shadow-*)]` trên Tailwind 3 là MÀU bóng nên nút primary, modal, ô nhập khi focus đều không có bóng (ghi chú "không mất shadow-glow" ở trên là sai) → thêm boxShadow sm/md/lg/glow/glow-danger vào tailwind.config.js + khai báo cho twMerge trong lib/cn.ts. Dùng `shadow-glow`, `shadow-lg`...
  - Hover nút danger `bg-[var(--danger)]/25` không sinh CSS → dùng color-mix.
  - Bo góc theo token: nút/ô nhập/thẻ 10px (trước là 14px), modal 20px (trước 16px), badge 6px, card 14px.
  - Field tự nối label với Input/Textarea/Select bên trong (fieldContext.ts); mỗi Field chỉ bọc 1 control.
  - Textarea/Select focus có glow giống Input; ô lỗi có glow đỏ.
  - Modal: bấm nền đóng ở click thay vì mousedown và trả focus đúng; chặn bấm đúp nút trong lúc hiệu ứng đóng; giữ Esc không đóng luôn modal dưới; Esc khi bộ gõ đang ghép chữ không đóng modal; modal dưới đóng trước/cùng lúc thì modal trên kế thừa nơi trả focus; z-index từ 50 tăng theo chồng, không tăng mãi; hết 2 lỗi ESLint.
  - Reviewer đã chạy: typecheck, build, ESLint 0 error ở các file S06; `node scripts/dev/s06-check.mjs [thư mục ảnh]` trên app thật đạt hết, xem ảnh dark + light + modal; modal-stack thử riêng ca đóng cùng lúc đạt. CHƯA KIỂM CHỨNG — cần người dùng: Esc khi đang gõ Unikey/IME trong modal, giữ phím Esc, bấm đúp nút trong modal, rê chuột nút danger.
  - Nợ: RadioCard chưa có phím mũi tên (hiện dùng Tab + Space/Enter) → S18. S07 xoá nhóm `storybook` và `app.detectorTitle/checkAgain/checking` trong strings.ts cùng trang tạm.

### S05 — Browser detector + preload API + window controls — 2026-12-19
- Đã làm: src/main/services/browser-detector.ts (BROWSER_PATHS SPEC 6.1, expand %VAR% bằng process.env bỏ qua biến thiếu; fallback registry một lần PowerShell cho cả 3 exe HKLM→HKCU App Paths, Get-ItemProperty -LiteralPath, ConvertTo-Json, UTF8, timeout 3s windowsHide, bỏ nháy + expand + chỉ nhận existsSync, KHÔNG reg.exe; version từ thư mục con số phiên bản cạnh exe lấy cao nhất so từng số, không chạy exe --version; platform!=win32 → installed=false hết; detect chồng nhau dùng chung một lượt); src/main/ipc/index.ts registerIpc(getWindow) đăng ký TẤT CẢ channel bằng wrapHandler đúng 1 lần trong whenReady + attachWindowEvents(win) trong createWindow cho maximize/unmaximize → window:maximized-changed, mọi send kiểm isDestroyed; browsers detect/list thật + event browsers:updated; window min/toggleMax/close/isMaximized thật; app getVersion/openDataFolder/getSettings/setSettings qua settings.repo (key appSettings); profiles:*/proxies:* stub UNKNOWN 'Chưa triển khai' (S09/S11); validateSettingsPatch trong shared/validation.ts; preload window.api đúng Api, invoke unwrap reject OBJECT THƯỜNG {name:'AppError',code,params}, on() whitelist EVENTS + unsubscribe gỡ đúng listener bọc + chỉ chuyển payload; env.d.ts Window.api; detectBrowsers() sau migrate không await, không chặn cửa sổ; App.tsx tạm JSON browsers.list() + Kiểm tra lại + min/max/close (chuỗi trong strings.ts).
- File chính: src/main/services/browser-detector.ts, src/main/ipc/index.ts, src/preload/index.ts, src/shared/validation.ts, src/main/index.ts, src/renderer/src/App.tsx, src/renderer/src/env.d.ts, scripts/dev/s05-check.mjs (script kiểm tra tạm, không vào build).
- Cách kiểm tra: typecheck pass, build pass trên máy Phúc. Chạy app build thật + gọi window.api thật trong renderer qua CDP (electron --remote-debugging-port=9223, node scripts/dev/s05-check.mjs main|close-early).
- Trường hợp lỗi/biên (từng dòng trong prompt): Đạt — Chrome installed=true exePath C:\Program Files\Google\Chrome\Application\chrome.exe version 159.0.8154.110; Edge installed=true C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe version 159.0.4402.55; Cốc Cốc trên máy test CÓ cài nên installed=true C:\Program Files\CocCoc\Browser\Application\browser.exe version 156.0.8078.102 (prompt giả định chưa cài → false, máy thật khác). Đạt — setSettings({theme:'blue'}) reject {name:'AppError',code:'VALIDATION_ERROR',params:{field:'theme'}}; key lạ {foo:1} → VALIDATION_ERROR field foo; settings round-trip dark→light→dark đúng. Đạt — on('abc') throw Error 'Kênh sự kiện không hợp lệ: abc', không đăng ký; on() trả unsubscribe function. Đạt — tạm đổi cả 3 đường dẫn Chrome trong BROWSER_PATHS thành sai: registry fallback tìm đúng chrome.exe, installed=true (chứng minh fallback D9); tạm đổi thêm tên exe registry thành chrome-sai.exe: chrome=false, app không crash; đã trả lại code gốc + build lại. Đạt — detect 2 lần song song + 1 lần nữa: không lỗi, list vẫn đúng 3 dòng chrome/coccoc/edge, DB không trùng (lastCheckedAt cập nhật). Đạt — đóng cửa sổ ngay khi renderer vừa lên (close-early, 3 lần): app thoát, log không có 'Object has been destroyed' (grep = 0). Đạt — min/max/close qua window.api: isMaximized false→true→false, minimize gọi OK, toggle từ minimized → maximized, event window:maximized-changed nhận [true,false,true,false]. Đạt — profiles.list() và proxies.list() reject {name:'AppError',code:'UNKNOWN',params:{err:'Chưa triển khai'}}. Đạt — typecheck + build pass.
- Còn dở / cần lát sau biết: GUI bấm tay trực tiếp CHƯA KIỂM CHỨNG qua SSH (đã kiểm chứng qua CDP gọi đúng window.api + DOM hiện JSON/title; Phúc mở npm run dev bấm Kiểm tra lại/min/max/close để xác nhận cảm giác thật). app:openDataFolder chưa gọi thật trong script (tránh mở Explorer trên máy Phúc khi test) — code shell.openPath(userData), lỗi chỉ log warn. Settings lưu key 'appSettings' trong bảng settings; main vẫn dùng DEFAULT_SETTINGS dark cho backgroundColor (theme thật từ DB + initialTheme là việc S07/S17 theo REVIEW D10). Thứ tự browsers.list() theo id (chrome, coccoc, edge).
- Lỗi đã biết: không. Lưu ý: detect khi phải fallback registry mất ~0,6–2,9s (PowerShell) nhưng chạy async sau migrate, không chặn hiển thị cửa sổ.

#### Sửa sau review S05 — 2026-12-19
- Detect lúc khởi động giờ gửi `browsers:updated` (trước đó chỉ nút "Kiểm tra lại" gửi, nên lần mở đầu UI có thể kẹt ở "chưa cài"). `registerIpc()` trả `{ detectAndNotify }`.
- Registry: thử hết giá trị HKLM rồi HKCU (trước đó dừng ở HKLM dù file không còn); Cốc Cốc chỉ nhận đường dẫn có thư mục `CocCoc` vì `browser.exe` là tên chung (Yandex cũng dùng).
- PowerShell lỗi/quá 3s: giữ exePath lần trước nếu file còn, không ghi đè thành "chưa cài".
- `setSettings({theme: undefined})` không còn xoá theme đang lưu; settings đọc từ DB được kiểm lại, sai thì dùng mặc định.
- `openDataFolder` lỗi → ném `UNKNOWN {err}` thay vì báo thành công.
- Xoá `src/preload/index.d.ts` (khai báo `api: unknown` trùng với env.d.ts). Bật `sandbox: true` (khác prompt S01, đúng AGENTS 5): preload chỉ được import `electron` + `@shared/*`, không dùng `fs`/`path`.
- Đã chạy: build pass; `node scripts/dev/s05-detector-cases.mjs` đạt hết; `s05-check.mjs main|close-early` trên app build thật (thư mục dữ liệu tạm) đạt; giả lập thiếu đường dẫn chuẩn → UI tự chuyển false → true sau khi detect xong.
- CHƯA KIỂM CHỨNG — cần người dùng: bấm chuột trực tiếp các nút (npm run dev); `openDataFolder` mở Explorer.

### S04 — Database + migrations + repositories — 2026-12-19
- Đã làm: src/main/utils/paths.ts (getUserDataDir/getDbPath/getProfilesBaseDir/getProfileDir/getLogPath); src/main/utils/log.ts info/warn/error console + file logs/app.log append, xoay vòng >5MB sang app.log.1; wrap.ts chuyển console.error sang log.error; src/main/db/index.ts openDb singleton better-sqlite3 WAL + foreign_keys, file hỏng → đổi tên .corrupt-<timestamp> (+wal/shm), tạo mới, getStartupWarnings() chứa DB_CORRUPTED; migrations.ts theo PRAGMA user_version trong transaction, migration1 browsers/proxies(+last_test_latency_ms)/profiles/index/settings, KHÔNG profiles_fts/trigger (REVIEW D2), seed 3 browser; repos browsers/profiles/proxies/settings với mapper snake↔camel, toPublicProxy hasPassword không password, proxies get trả passwordEnc nội bộ main; main/index.ts openDb khi whenReady.
- File chính: src/main/utils/paths.ts, src/main/utils/log.ts, src/main/db/index.ts, src/main/db/migrations.ts, src/main/db/repos/*.repo.ts, src/main/index.ts, src/main/ipc/wrap.ts.
- Đường dẫn DB thực tế: C:\Users\Admin\AppData\Roaming\Browser Manager\browser-manager.db (log: ...\logs\app.log).
- Cách kiểm tra: typecheck pass, build pass; chạy app build thật 3 lần, log đều "DB ready, user_version=1, browsers=3, profiles=0, proxies=0"; lần 2 không seed trùng; xoá DB (rỗng) chạy lại tạo mới bình thường.
- Còn dở / cần lát sau biết: chưa IPC/service/tạo thư mục profile (đúng phạm vi); repo delete export qua alias remove as delete (delete là từ khoá); validation đã có validateCreate/UpdateProfileInput từ S03, service S09/S11 gọi; GUI chưa kiểm chứng trực tiếp qua SSH.
- Lỗi đã biết: không.
- Đã sửa theo review: (1) mọi thời gian dùng strftime('%Y-%m-%dT%H:%M:%fZ','now') = ISO UTC có Z (datetime('now') bị JS hiểu là giờ địa phương, lệch 7h). Service ở S09/S11 nếu tự tạo thời gian phải dùng new Date().toISOString(). Đã sửa thẳng migration1 vì chưa phát hành; DB dev cũ đã đổi tên thành browser-manager.db.bak-s04 (xoá được). (2) Tìm kiếm profile bỏ LIKE, lọc bằng JS qua src/shared/search.ts (normalizeSearch/matchesSearch: bỏ dấu, đ→d, không phân biệt hoa thường) — renderer dùng lại hàm này. (3) openDb chỉ đổi tên .corrupt khi SQLITE_CORRUPT/SQLITE_NOTADB, lỗi khác throw; openAt đóng kết nối trước khi ném (Windows không cho rename file đang mở); singleton chỉ gán sau khi migrate xong. Reviewer đã chạy thật: DB mới OK, file rác → đổi tên .corrupt + tạo DB mới OK.

### S03 — Shared types + AppError + IPC wrapper — 2026-12-19
- Đã làm: src/shared/types.ts (BrowserId/ProxyType/BrowserInfo/Proxy không password chỉ hasPassword/ProxyInput password?+clearPassword?/Profile/CreateProfileInput/UpdateProfileInput Partial không userDataDir+browserId kèm ghi chú không cho đổi browser/ProfileFilter/LaunchOptions/ProxyTestResult/ProfileStatus/AppSettings{theme}); src/shared/errors.ts (ErrorCode SPEC §9 + REVIEW bổ sung, AppError{code,params}, IpcResult<T>); src/shared/ipc.ts (IPC browsers/profiles/proxies/app/window, EVENTS, EventPayloads generic map, interface Api theo SPEC 6.7 + window.* + app.getSettings/setSettings thay setTheme + profiles.statuses() Record<string,ProfileStatus> + on() chỉ channel EVENTS); src/main/ipc/wrap.ts wrapHandler (AppError→{ok:false,error}, lỗi khác UNKNOWN params.err, log console.error ở main — log.ts chưa có, lát sau thay); src/shared/validation.ts validateProfileInput/validateProxyInput luật REVIEW C8 throw VALIDATION_ERROR{field}, hàm thuần; alias @shared cho main/preload/renderer trong electron.vite.config.ts + tsconfig.node/web (include src/shared).
- File chính: src/shared/types.ts, src/shared/errors.ts, src/shared/ipc.ts, src/shared/validation.ts, src/main/ipc/wrap.ts, electron.vite.config.ts, tsconfig.node.json, tsconfig.web.json.
- Cách kiểm tra: npm run typecheck pass (node+web); npm run build pass. Import thử @shared/types thật ở main (DEFAULT_SETTINGS: AppSettings dùng cho backgroundColor) và renderer (App.tsx useState<AppSettings['theme']>) — ghi chú: DEFAULT_SETTINGS tạm ở main, settings thật đọc DB ở S17.
- Còn dở / cần lát sau biết: chưa implement service, preload thật ở S05 (unwrap IpcResult + throw lại AppError theo REVIEW C10); GUI chưa kiểm chứng qua SSH. Event windowMaximizedChanged payload chốt {isMaximized:boolean}.
- Lỗi đã biết: không.
- Đã sửa theo review: validation.ts tách validateCreateProfileInput (bắt buộc name + browserId) / validateUpdateProfileInput (cấm browserId, userDataDir) / validateProxyInput; nhận `unknown`, kiểm typeof mọi trường, browserId/type phải thuộc BROWSER_IDS/PROXY_TYPES (export mới trong types.ts) → sai luôn là VALIDATION_ERROR {field}, không rơi vào UNKNOWN. Reviewer chạy thử 15 tình huống: đúng. Màu nền light ở main = #F7F8FB. Prompt S04 bổ sung cột proxies.last_test_latency_ms (SPEC §5 thiếu).

### S02 — Tailwind + design tokens + helpers — 2026-12-18
- Đã làm: tailwind.config.js + postcss.config.js (content đúng renderer, fontFamily/fontSize UI_SPEC 2.3, borderRadius map var(--r-*), zIndex 60, không map màu); src/renderer/src/styles/tokens.css copy chính xác token dark/light + font vars + motion UI_SPEC 2.1/2.2/2.3/2.6; styles/globals.css (tailwind directives, import tokens, body var(--bg-base)/var(--text-primary) 13px antialiased, scrollbar 8px, keyframes ping-slow, user-select none trừ input/textarea, focus-visible UI_SPEC 8.2); import globals vào main.tsx; lib/cn.ts; lib/strings.ts STRINGS rỗng đủ nhóm app/sidebar/profile/proxy/launch/toast/error; App.tsx token preview tạm (5 ô bg, 3 màu text, 4 semantic, nút gradient, nút đổi data-theme) dùng bg-[var(--...)].
- File chính: tailwind.config.js, postcss.config.js, src/renderer/src/styles/tokens.css, src/renderer/src/styles/globals.css, src/renderer/src/lib/cn.ts, src/renderer/src/lib/strings.ts, src/renderer/src/App.tsx, src/renderer/src/main.tsx.
- Cách kiểm tra: npm run typecheck pass; npm run build pass; CSS build ra chứa --bg-base, data-theme light, ping-slow.
- Còn dở / cần lát sau biết: chưa kiểm chứng GUI bằng npm run dev (làm qua SSH) — cần Phúc mở dev, bấm đổi theme kiểm tra 2 theme. Token preview sẽ bị thay ở S07. Font hệ thống Inter/Segoe UI, không CDN.
- Lỗi đã biết: không.
- Đã sửa theo review: thêm `color-scheme` dark/light vào tokens.css để control gốc (select, checkbox, scrollbar textarea) theo theme. Reviewer đã xem cả 2 theme trên bản build: đúng. Ghi 3 mục nợ kỹ thuật cho S06/S10/S13/S15.


### S01 — Khởi tạo dự án electron-vite + git — 2026-12-18
- Đã làm: git init + commit tài liệu; scaffold electron-vite react-ts ngay trong thư mục dự án (không ghi đè .md/prompts/); package.json name browser-profile-manager, productName Browser Manager, version 1.0.0, postinstall electron-builder install-app-deps; cài đúng deps/devDeps S01; BrowserWindow frame:false 1280x800 min 960x600 nền #0B0D12, show khi ready-to-show, contextIsolation true/nodeIntegration false/sandbox false; App.tsx chỉ hiện "Browser Manager"; TypeScript strict; .gitkeep ở src/shared, src/main/services, src/main/db, src/main/utils.
- File chính: package.json, src/main/index.ts, src/preload/index.ts, src/renderer/index.html, src/renderer/src/App.tsx. Cấu trúc renderer thực tế: src/renderer/index.html + src/renderer/src/...
- Cách kiểm tra: npm install xong, postinstall rebuild better-sqlite3 cho Electron 44.13.3 không lỗi; npm run typecheck pass; npm run build pass (out/main, out/preload, out/renderer). Node v26.13.1, npm 11.20.0.
- Còn dở / cần lát sau biết: chưa kiểm chứng GUI bằng npm run dev (làm qua SSH); S02 làm Tailwind + tokens. Cảnh báo peer eslint khi npm install (không chặn build).
- Lỗi đã biết: không.
- Đã sửa theo review: preload chỉ expose `window.api` (bỏ `window.electron`/ipcRenderer, gỡ @electron-toolkit/preload); xoá ipcMain 'ping'; appId + AppUserModelId = com.browsermanager.app; bỏ author/homepage template; index.html lang="vi"; gỡ @types/uuid (uuid 14 có sẵn kiểu). Reviewer đã chạy thử app 15s không lỗi. App.tsx còn hex tạm — S02 thay bằng token. electron-builder.yml còn phần mac/linux/publish mẫu — S19 dọn.

<!--
Mẫu:
### Sxx — <tên> — <YYYY-MM-DD>
- Đã làm:
- File chính:
- Cách kiểm tra:
- Trường hợp lỗi/biên (từng dòng trong prompt → Đạt / Không đạt / CHƯA KIỂM CHỨNG + lý do):
- Còn dở / cần lát sau biết:
- Lỗi đã biết:
-->
