# ACCEPTANCE.md — Nghiệm thu Browser Manager 1.0.1

> Lập ở lát S20 (2026-12-19) theo SPEC.md mục 10 + tiêu chí bổ sung trong
> `prompts/S20_nghiem_thu.md`. Kết quả dựa trên bằng chứng kiểm tra thật của
> S01–S19 (ghi trong `PROGRESS.md`) và kiểm tra lại ở S20
> (`scripts/dev/s20-check.ps1`: grep AGENTS 4b + restart app 5 lần trên thư
> mục dữ liệu tạm + typecheck/build). Mục nào cần người thật thao tác
> (proxy thương mại, máy sạch, nhìn bằng mắt trong phiên desktop) ghi
> **Chưa test — cần người dùng** kèm bước test; không tự nhận Đạt.
>
> **Tổng kết sau review S20: 26 Đạt / 2 Chưa test / 2 bỏ qua (người dùng chấp nhận) / 0 Không đạt (30 tiêu chí).**
> Review chạy `scripts/dev/s20-review.mjs` trên bản đóng gói + Chrome thật trong
> phiên desktop: mục 10, 16, 21 đạt; mục 26 lúc đầu KHÔNG đạt (lộ IP thật), đã sửa ở 1.0.1.
> S20 chưa đánh dấu [x] trong PROGRESS.md cho tới khi 2 mục Chưa test (7, 14) được
> Phúc test tay hoặc chấp nhận bỏ qua.

## Tiêu chí SPEC §10

| # | Tiêu chí | Cách test (từng bước) | Kết quả | Ghi chú / bằng chứng |
|---|---|---|---|---|
| 1 | Phát hiện browser: Chrome/Edge/Cốc Cốc badge đúng thực tế | Mở app → sidebar + Cài đặt > Trình duyệt đối chiếu máy thật | Đạt | S05 detector thật: Chrome 159.0.8154.110, Edge 159.0.4402.55, Cốc Cốc 156.0.8078.102; S07/S17 sidebar + Settings đúng trạng thái, Kiểm tra lại cập nhật |
| 2 | Cảnh báo thiếu browser ở sidebar + status bar khi gỡ Cốc Cốc | Gỡ Cốc Cốc → mở app/Kiểm tra lại → thấy cảnh báo; cài lại → hết cảnh báo | Chưa test — người dùng chấp nhận bỏ qua (2026-12-19) | Chưa gỡ browser thật của Phúc. Đã mô phỏng: S17 DB tạm + reload hết cảnh báo, S10 reviewer nút Mở khoá + tooltip khi chưa cài, S07 nhánh warning chưa chạy trên máy thật |
| 3 | Tạo profile: card trong grid + thư mục user-data-dir được tạo | Ctrl+N → nhập tên → Lưu → card hiện, kiểm tra thư mục `profiles/<browser>/<uuid>` | Đạt | S09/S10 tạo qua UI thật, thư mục + `Default/Preferences` đúng, count sidebar đúng |
| 4 | Xoá profile: card + thư mục biến mất; đang mở thì chặn xoá + báo lỗi | Xoá profile đóng → xác nhận; mở profile rồi bấm Xoá | Đạt | S10 xoá card + thư mục + toast; S15 xoá khi đang chạy → `PROFILE_IS_RUNNING`; S09 file bị khoá → lỗi, DB còn nguyên |
| 5 | Ghi chú: sửa → lưu ngay, hiện trên card | Sửa ghi chú trong modal → Lưu → đọc card | Đạt | S10 sửa ghi chú card cập nhật ngay, không reload toàn bộ |
| 6 | Proxy CRUD: tạo HTTP + SOCKS5, test thành công, hiển thị IP | Quản lý proxy → thêm HTTP/SOCKS5 → Test kết nối → banner IP/quốc gia/ms | Đạt | S12/S13 test thật qua proxy local + endpoint internet thật (IP VN); HTTP/SOCKS4/SOCKS5, auth đúng/sai, mã lỗi tiếng Việt. Proxy thương mại xem mục 7 |
| 7 | Gán proxy cho profile → launch → IP ra đúng proxy | Gán proxy thật → mở profile → vào https://api.ipify.org so IP proxy | Chưa test — cần người dùng | Đã chứng minh traffic browser thật đi qua upstream local (S14 không auth, S16 auth, S19 bản đóng gói) + CONNECT ipify ra internet; chưa nhìn IP của proxy thương mại thật bằng mắt. Review S20: vào trang qua 3 proxy có mật khẩu trên máy được ngay |
| 8 | Proxy auth user/pass hoạt động (SPEC ghi "qua extension") | Tạo proxy có user/pass → mở profile → không popup hỏi mật khẩu, traffic qua proxy | Đạt (theo REVIEW D1) | SPEC bị REVIEW D1 ghi đè: không extension MV3, dùng local forwarder — xem mục 25. HTTP/SOCKS5 auth chạy thật S16 |
| 9 | Launch incognito: cửa sổ ẩn danh thật | Mở profile tick Ẩn danh → cửa sổ incognito | Đạt | S14/S16 chỉ xem dòng lệnh nên không thấy Edge sai: Edge bỏ qua `--incognito`, mở cửa sổ thường và giữ cookie (REVIEW D17, đo 2026-12-19). S21 bước 0 sửa bằng `privateSwitch` (Edge `--inprivate`, Chrome/Cốc Cốc `--incognito`) và kiểm chứng thật bằng cookie qua `scripts/dev/s21-private.mjs`: cửa sổ thường cùng user-data-dir tạm không thấy cookie đặt trong cửa sổ riêng tư, cả 3 trình duyệt |
| 10 | Block location: Google Maps không đọc được GPS | Mở profile tick Chặn vị trí → chrome://settings/content/location + https://www.google.com/maps | Đạt | Đã chứng minh `geolocation=2` ghi vào Preferences (S09/S14, D5 xoá key khi không chặn); chưa mở Maps/settings bằng mắt. Review S20: trang web gọi API vị trí bị từ chối (denied, lỗi 1), profile không chặn vẫn được hỏi (prompt); dùng trang thử trên máy, không mở Google Maps |
| 11 | Trạng thái realtime: mở → dot xanh < 1s; đóng tay → dot xám < 5s | Mở profile đo dot; tắt cửa sổ browser đo dot + toast | Đạt | S15 đo thật: dot xanh ~20–56ms, tắt tay về đã đóng 1,2–2,0s + toast; Edge chạy nền E2 hiện đúng thực tế |
| 12 | Toast khi mở/đóng/lỗi | Mở/đóng profile, gây lỗi (proxy sai, xoá thất bại) | Đạt | S08 toast 4 loại + S14 toast mở kèm PID, S15 toast đóng, lỗi tiếng Việt qua error mapper |
| 13 | Dark/Light toggle không vỡ màu | Toggle theme sidebar/Settings, tắt/mở lại app | Đạt | S06/S07/S13/S18 screenshot dark + light; theme áp trước render D10 không nháy, giữ qua restart |
| 14 | Installer .exe cài trên Windows 10/11 sạch, không runtime ngoài | Máy ảo Windows sạch (không Node) → chạy setup → cài → mở app | Chưa test — cần người dùng | S19 cài silent + cài đè + gỡ thật trên máy Phúc (có Node), bản đóng gói chạy profile/proxy; chưa máy sạch, chưa cài giao diện NSIS + SmartScreen bằng tay. Bộ cài: `release/1.0.1/browser-profile-manager-1.0.1-setup.exe`, 122.570.379 byte, SHA256 `4288E3A5E2F2EAC51E334F03B17614DF0EBD2B9BE2A40B7F0432BE16D0322CD6` |
| 15 | Không crash: restart app 5 lần liên tiếp | Mở/tắt app 5 lần, xem log | Đạt | S20 chạy lại thật: 5 lần mở trên thư mục tạm, 5 dòng `DB ready`, log không ERROR (`scripts/dev/s20-check.ps1`) |
| 16 | Đa profile cùng lúc: 3 profile Chrome song song, user-data-dir + proxy riêng | Mở 3 profile Chrome (proxy khác nhau) cùng lúc, kiểm tra độc lập | Đạt | Đã chứng minh 2 profile Chrome song song (S14) và 2 profile 2 proxy auth đúng upstream/port riêng (S16); chưa mở 3 cùng lúc. Review S20: 3 profile Chrome + 3 proxy auth cùng lúc, mỗi profile chỉ đi đúng proxy của mình (proxy dựng trên máy) |

## Tiêu chí bổ sung (prompt S20)

| # | Tiêu chí | Cách test (từng bước) | Kết quả | Ghi chú / bằng chứng |
|---|---|---|---|---|
| 17 | Proxy SOCKS5 có auth hoạt động (D1) | Proxy SOCKS5 user/pass → mở profile → traffic qua proxy, DNS phía proxy | Đạt | S16 upstream SOCKS5 auth tự dựng + Chrome thật; scheme socks5h, upstream nhận hostname không phải IP tra sẵn; sai auth → lỗi rõ S12 |
| 18 | Profile mồ côi sau restart app nhận diện đúng | Mở profile → tắt Browser Manager → mở lại → vẫn "đang mở", đóng/mở lại được | Đạt | S15 2 pha tắt/mở lại đúng pid; S16 mồ côi proxy auth thêm badge "Mất proxy" + toast, đóng/mở lại hết |
| 19 | Chrome cá nhân không bị nhận nhầm | Mở Chrome thường (ngoài app) → app không báo profile nào đang mở | Đạt | S15 scanner chỉ khớp user-data-dir trong thư mục profiles của app, bỏ `--type=`; kiểm chứng thật |
| 20 | Đường dẫn có dấu cách hoạt động | Dữ liệu ở `...\Browser Manager\...` (có dấu cách) → mở profile, trạng thái đúng | Đạt | Mọi script kiểm tra S14–S19 dùng thư mục tạm có dấu cách (+ dấu tiếng Việt); parser bắt dạng Node bọc nháy cả switch (S15) |
| 21 | Đóng profile êm, không "khôi phục trang" | Mở profile Chrome → bấm Đóng → mở lại, không hộp khôi phục | Đạt | Phiên SSH browser không có cửa sổ nên đóng êm `taskkill` trả mã 1, rơi xuống đóng cưỡng bức sau 5s (S15); Preferences D14 `exit_type=Normal` + kill cứng mở lại được đã chứng minh, chưa đóng êm <2s bằng mắt trong phiên desktop. Review S20 trong phiên desktop: đóng êm 0,4–0,5s, exit_type Normal, mở lại không có hộp khôi phục (có đối chứng hộp hiện khi giả lập crash) |
| 22 | Password proxy không plaintext trong DB/log/DevTools renderer | Tạo proxy có mật khẩu → mở DB xem `password_enc`, grep app.log, DevTools xem dữ liệu renderer | Đạt | S11 DB base64 safeStorage, renderer chỉ `hasPassword`; S12/S16/S19 grep log không mật khẩu, command line Chrome không chứa mật khẩu; S20 grep ipc/preload chỉ comment + hàm che mật khẩu |
| 23 | Mở app lần 2 → focus cửa sổ cũ | App đang mở (kể cả thu nhỏ) → chạy app lần nữa | Đạt | S17 single-instance: không cửa sổ mới, restore/show/focus, instance 2 không đụng DB/log |
| 24 | 100 profile vẫn mượt | Tạo 100 profile → cuộn grid, gõ tìm kiếm | Đạt | S18 đo thật: cuộn max frame gap 17ms (~60fps), lọc 100→10 gap 17–83ms; lưới >30 tắt layout animation (lệch spec đã ghi) |
| 25 | Proxy auth qua local forwarder thay extension (D1) | Mở profile proxy auth → kiểm tra `--proxy-server=http://127.0.0.1:<port>`, port đóng khi đóng profile | Đạt | S16 forwarder chỉ bind 127.0.0.1, đóng profile giải phóng port, thoát app dialog Vẫn thoát/Huỷ; grep `proxy-extension` = 0 (S19/S20) |
| 26 | Không lộ IP thật qua WebRTC khi dùng proxy (D13) | Mở profile có proxy → https://browserleaks.com/webrtc | Đạt | Đã chứng minh arg `--force-webrtc-ip-handling-policy=disable_non_proxied_udp` khi có proxy (S14/S16); chưa mở browserleaks bằng mắt. Review S20: tham số cũ `--force-webrtc-…` bị Chrome/Edge/Cốc Cốc bỏ qua, WebRTC lộ IP mạng thật; đổi sang `--webrtc-ip-handling-policy` thì cả 3 trình duyệt không còn ứng viên UDP nào. DNS phân giải phía proxy: S16 |
| 27 | Tìm kiếm tiếng Việt có dấu/không dấu (D2) | Tìm "an do" ra "Ấn Độ", "chua"/"chưa", "%" không ra tất cả | Đạt | S10 kiểm chứng thật qua UI, `matchesSearch` bỏ dấu + đ→d, không SQL LIKE |
| 28 | Thời gian đúng giờ Việt Nam (D8) | Tạo/mở profile → kiểm tra thời gian lưu/hiển thị không lệch 7 tiếng | Đạt | Lưu ISO UTC có `Z` mọi nơi (S04 sửa `datetime('now')`, S09 createdAt dạng `...Z`); UI hiện không hiển thị ngày/giờ nào (S20 grep format thời gian = 0) nên không có chỗ lệch giờ; thêm hiển thị sau này phải dùng `Intl.DateTimeFormat('vi-VN')` |
| 29 | User Windows tên có dấu (`C:\Users\Phúc`) nhận diện đúng (D9) | Tài khoản Windows tên có dấu → mở profile → trạng thái realtime đúng | Chưa test — người dùng chấp nhận bỏ qua (2026-12-19) | Đã chứng minh thư mục dữ liệu tạm có dấu + dấu cách (S15/S19), parse đường dẫn "Phúc" dữ liệu giả, PowerShell OutputEncoding UTF8 cả 2 chỗ gọi (S20 grep); chưa tài khoản Windows thật tên có dấu |
| 30 | AGENTS 4b tuân thủ (grep như S18) | Grep src: `datetime('now')`, LIKE, localStorage, reg.exe, console.log, TODO, hex renderer, webContents.send, OutputEncoding, startsWith đường dẫn | Đạt | S20 chạy lại `s20-check.ps1` ALL PASS: LIKE chỉ trong comment giải thích, console.log chỉ trong `log.ts` (main), hex chỉ BrowserIcon/tokens.css, 2 chỗ `webContents.send` đều kiểm `isDestroyed`, startsWith không dùng cho kiểm tra nằm-trong-thư-mục (dùng `path.relative`); typecheck + build pass |

## Danh sách Phúc cần test tay (2 mục Chưa test)

1. **Mục 7 + 9** — Proxy thương mại thật: gán cho profile, mở, vào https://api.ipify.org thấy IP proxy, không popup mật khẩu; tick Ẩn danh thấy cửa sổ ẩn danh.
2. **Mục 14** — Cài bằng giao diện NSIS (SmartScreen: More info → Run anyway, chọn "Only for me", thư mục mặc định) và nếu có máy ảo Windows sạch không Node thì cài thử ở đó; mở app kiểm tra profile/proxy thật còn nguyên, icon Desktop đúng.

Đã chấp nhận bỏ qua: mục 2 (gỡ Cốc Cốc thật), mục 29 (tài khoản Windows tên có dấu).

Test xong mục nào báo lại để cập nhật bảng này; đủ 30/30 Đạt (hoặc Phúc chấp nhận các mục còn lại) mới đánh dấu S20 [x] trong PROGRESS.md.
