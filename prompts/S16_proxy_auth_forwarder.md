# S16 — Proxy có xác thực qua local forwarder

```
LÁT S16: Hỗ trợ proxy có username/password (HTTP, HTTPS, SOCKS4, SOCKS5) bằng local forwarder — KHÔNG dùng extension.

Đọc: REVIEW.md A1 (D1) KỸ, C5, C6, E4. src/main/services/browser-launcher.ts (TODO(S16)), process-monitor.ts, proxy-service.ts (getProxyWithSecret).

Việc cần làm:
⚠ Bẫy:
- proxy-chain@3 chỉ có ESM, main build ra CommonJS (AGENTS 4b.9). Thử import trước; gặp ERR_REQUIRE_ESM → cấu hình electron-vite bundle proxy-chain cho main (không externalize) và ghi vào PROGRESS.md.
- proxy-chain hỗ trợ upstream: http:, https:, socks4:, socks4a:, socks5:, socks5h: (đã kiểm trong node_modules/proxy-chain/dist/server.js). Dùng socks5h nếu cần DNS phía proxy (tránh lộ DNS) — kiểm tra và ghi lại.
- Đóng server bằng `server.close(true)` (đóng cả kết nối đang mở), nếu không port vẫn bị giữ.

1. src/main/services/proxy-forwarder.ts dùng thư viện proxy-chain:
   - startForwarder(profileId, upstream: {type, host, port, username, password}): Promise<{ port }>
     • upstreamUrl = `${scheme}://${encodeURIComponent(user)}:${encodeURIComponent(pass)}@host:port` (scheme: http/https/socks4/socks5 — kiểm tra proxy-chain có hỗ trợ socks4 không; nếu không → AppError PROXY_FORWARDER_FAILED reason "SOCKS4 có xác thực không được hỗ trợ").
     • new ProxyChain.Server({ port: 0, host: '127.0.0.1', verbose: false, prepareRequestFunction: () => ({ upstreamProxyUrl }) }) → listen → lấy port thật (server.port sau listen).
     • Không bao giờ log upstreamUrl (có mật khẩu) — log dạng type://***@host:port.
     • CHỈ bind 127.0.0.1 (không 0.0.0.0) để máy khác trong LAN không dùng ké được.
   - stopForwarder(profileId), stopAll(), getForwarder(profileId).
   - Map profileId → server. Nếu profile đã có forwarder (sót) → đóng cái cũ trước.
2. browser-launcher.ts: proxy có username →
   - Giải mã password (null → AppError PROXY_FORWARDER_FAILED "Không giải mã được mật khẩu, hãy nhập lại mật khẩu proxy").
   - startForwarder → args --proxy-server=http://127.0.0.1:<port> + --proxy-bypass-list=<-loopback> + `--force-webrtc-ip-handling-policy=disable_non_proxied_udp` (D13).
   - Spawn lỗi → stopForwarder (rollback).
   - Xoá TODO(S16).
3. Vòng đời: process-monitor detach profile → stopForwarder(profileId).
4. Profile mồ côi (C6): lúc app khởi động, profile đang chạy mà dùng proxy có auth → forwarder đã mất → emit event mới 'profile:proxy-lost' {profileId} → renderer toast warning "Profile "X" mất kết nối proxy xác thực. Hãy đóng và mở lại." và card hiển thị badge cảnh báo nhỏ cạnh dòng proxy. (Thêm event vào shared/ipc.ts + preload whitelist.)
5. Thoát app (C5): trong main, before-quit → nếu có forwarder đang chạy → event.preventDefault() → dialog.showMessageBox (tiếng Việt, nút "Vẫn thoát" / "Huỷ", cancelId = Huỷ) → Vẫn thoát: đặt cờ `isQuitting = true` → await stopAll() → app.quit().
   ⚠ Bẫy vòng lặp: app.quit() gọi lại before-quit → phải kiểm cờ isQuitting để không hỏi lần 2 / không lặp vô hạn. Nút X trên title bar cũng đi qua luồng này (window close → window-all-closed → quit). (Cài đặt "luôn ẩn xuống khay" để sau, không làm.)
   - Chuỗi tiếng Việt của dialog nằm ở main (ngoại lệ hợp lệ vì dialog native) — gom vào src/main/strings.ts.
6. Test proxy (S12) cho proxy có auth giữ nguyên cách cũ — không cần forwarder.

Kiểm tra trên máy thật (bắt buộc, cần ít nhất 1 proxy có auth thật; AI không tự làm được → ghi CHƯA KIỂM CHỨNG + bước test cho người dùng). Nếu không có proxy auth thật: dựng 1 proxy-chain local CÓ auth trong script dev làm upstream để test luồng:
- Proxy HTTP user/pass → mở profile → https://api.ipify.org ra IP proxy, KHÔNG hiện popup hỏi mật khẩu.
- Proxy SOCKS5 user/pass → như trên.
- Incognito + proxy auth → vẫn đúng IP.
- 2 profile, 2 proxy auth khác nhau mở cùng lúc → mỗi cái đúng IP của mình.
- Đóng profile → port forwarder được giải phóng (netstat -ano | findstr <port> không còn LISTENING).
- Thoát app khi còn profile proxy auth → có dialog cảnh báo; bấm Huỷ → app vẫn chạy; bấm "Vẫn thoát" → thoát hẳn, không hỏi lần 2.
- Lỗi: proxy auth sai mật khẩu → mở profile được nhưng trang báo lỗi proxy; app không crash, forwarder vẫn đóng khi đóng profile.
- Lỗi: sửa password_enc trong DB thành rác → mở profile → toast PROXY_FORWARDER_FAILED "Không giải mã được mật khẩu…", không spawn browser, không còn port forwarder sót.
- Mật khẩu có ký tự đặc biệt (@ : / # %) → vẫn chạy.
- Kiểm tra DNS: https://browserleaks.com/dns với SOCKS5 → không lộ DNS của nhà mạng (ghi kết quả).
- grep app.log → không có mật khẩu.
- typecheck + build pass.

Kết thúc: PROGRESS.md (ghi loại proxy auth nào đã test thật), commit "feat(S16): authenticated proxy via local forwarder".
```
