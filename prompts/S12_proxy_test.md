# S12 — Test proxy

```
LÁT S12: Kiểm tra kết nối proxy, lấy IP public + quốc gia + độ trễ.

Đọc: SPEC.md 6.6 (testProxy). REVIEW.md A6 (D6). src/main/services/proxy-service.ts.

Việc cần làm:
1. src/main/services/proxy-tester.ts: testProxy(proxyId): Promise<ProxyTestResult>
   - Lấy getProxyWithSecret(id).
   - http/https: dùng undici ProxyAgent({ uri: `${type}://host:port`, token nếu có auth: 'Basic ' + base64(user:pass) }) với `fetch` IMPORT TỪ 'undici' — ⚠ KHÔNG dùng fetch toàn cục của Electron/Node (khác phiên bản undici với ProxyAgent → dispatcher không khớp). Test xong luôn `await agent.close()` (kể cả khi lỗi) để không rò socket.
   - socks4/socks5: dùng socks-proxy-agent (`socks5://user:pass@host:port` — encodeURIComponent user/pass) với node:http.get; hết giờ thì `req.destroy()`. SOCKS4 chỉ có userId, không có mật khẩu → nếu proxy socks4 có password: vẫn test, kèm ghi chú trong detail.
   - Endpoint chính: http://ip-api.com/json?fields=status,message,query,countryCode → ip=query, country=countryCode.
     Fallback nếu lỗi/không phải JSON: https://api.ipify.org?format=json (chỉ có ip).
   - Timeout tổng 8s (AbortController). latencyMs = thời gian tới khi nhận response đầu tiên.
   - ⚠ Đổi so với bản cũ (REVIEW D12): KHÔNG trả câu tiếng Việt từ main. Sửa kiểu ProxyTestResult trong src/shared/types.ts: `error?: ProxyTestErrorCode` với `type ProxyTestErrorCode = 'REFUSED'|'TIMEOUT'|'AUTH_FAILED'|'NOT_FOUND'|'SOCKS_AUTH_FAILED'|'BAD_RESPONSE'|'OTHER'` + `detail?: string` (message gốc). Map: ECONNREFUSED→REFUSED; ETIMEDOUT/abort→TIMEOUT; 407 (undici báo dạng "Proxy response (407)…" — bắt bằng regex /\b407\b/)→AUTH_FAILED; ENOTFOUND/EAI_AGAIN→NOT_FOUND; lỗi xác thực từ thư viện socks→SOCKS_AUTH_FAILED; không parse được JSON→BAD_RESPONSE; còn lại→OTHER. Câu tiếng Việt cho từng mã đặt vào lib/strings.ts ở renderer (S13 dùng).
   - Lưu DB: setTestResult lưu ok/ip/country/latency; mã lỗi không cần lưu.
   - KHÔNG throw khi proxy lỗi — trả { ok:false, error }. Chỉ throw AppError khi proxyId không tồn tại.
   - Lưu kết quả vào DB (setTestResult) kể cả khi thất bại.
2. IPC proxies:test thật.
3. Tuỳ chọn (nếu dễ): proxies:testDraft(input: ProxyInput) để test proxy chưa lưu (form mới). Nếu làm → cập nhật Api/preload. Nếu không làm → ghi vào PROGRESS.md để S13 biết phải lưu trước khi test.
4. Không bao giờ log password ra file log (che bằng ***).

Kiểm tra (ghi kết quả từng dòng, loại nào không có proxy thật để test → ghi CHƯA KIỂM CHỨNG):
- Proxy HTTP thật (hoặc chạy tạm 1 proxy local bằng proxy-chain trong script dev) → ok:true, có ip.
- Proxy sai port → ok:false "Proxy từ chối kết nối" trong < 8s.
- Host rác → "Không tìm thấy host".
- Nếu có proxy SOCKS5 thật → test ok.
- Lỗi: proxy HTTP local (proxy-chain trong script dev) có bật auth, nhập SAI mật khẩu → AUTH_FAILED.
- Lỗi: host là IP không định tuyến được (vd 10.255.255.1) → TIMEOUT trong khoảng 8s (không treo lâu hơn).
- Lỗi: proxyId không tồn tại → AppError PROXY_NOT_FOUND (đây là trường hợp DUY NHẤT được throw).
- Bấm test 5 lần liên tiếp → không rò kết nối (không tăng dần số socket mở; xem Resource Monitor hoặc log).
- grep log → không có mật khẩu (che ***).
- typecheck + build pass.

Kết thúc: PROGRESS.md (ghi loại proxy nào đã test thật được, loại nào chưa), commit "feat(S12): proxy tester".
```
