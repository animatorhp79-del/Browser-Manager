# S12 — Test proxy

```
LÁT S12: Kiểm tra kết nối proxy, lấy IP public + quốc gia + độ trễ.

Đọc: SPEC.md 6.6 (testProxy). REVIEW.md A6 (D6). src/main/services/proxy-service.ts.

Việc cần làm:
1. src/main/services/proxy-tester.ts: testProxy(proxyId): Promise<ProxyTestResult>
   - Lấy getProxyWithSecret(id).
   - http/https: dùng undici ProxyAgent({ uri: `${type}://host:port`, token nếu có auth: 'Basic ' + base64(user:pass) }) với fetch của undici.
   - socks4/socks5: dùng socks-proxy-agent (`socks5://user:pass@host:port` — encodeURIComponent user/pass) với node:http.get.
   - Endpoint chính: http://ip-api.com/json?fields=status,message,query,countryCode → ip=query, country=countryCode.
     Fallback nếu lỗi/không phải JSON: https://api.ipify.org?format=json (chỉ có ip).
   - Timeout tổng 8s (AbortController). latencyMs = thời gian tới khi nhận response đầu tiên.
   - Map lỗi thân thiện: ECONNREFUSED → "Proxy từ chối kết nối", ETIMEDOUT/abort → "Hết thời gian chờ (8s)", 407 → "Sai tài khoản/mật khẩu proxy", ENOTFOUND → "Không tìm thấy host", SOCKS auth fail → "Xác thực SOCKS thất bại", khác → message gốc.
   - KHÔNG throw khi proxy lỗi — trả { ok:false, error }. Chỉ throw AppError khi proxyId không tồn tại.
   - Lưu kết quả vào DB (setTestResult) kể cả khi thất bại.
2. IPC proxies:test thật.
3. Tuỳ chọn (nếu dễ): proxies:testDraft(input: ProxyInput) để test proxy chưa lưu (form mới). Nếu làm → cập nhật Api/preload. Nếu không làm → ghi vào PROGRESS.md để S13 biết phải lưu trước khi test.
4. Không bao giờ log password ra file log (che bằng ***).

Kiểm tra:
- Proxy HTTP thật (hoặc chạy tạm 1 proxy local bằng proxy-chain trong script dev) → ok:true, có ip.
- Proxy sai port → ok:false "Proxy từ chối kết nối" trong < 8s.
- Host rác → "Không tìm thấy host".
- Nếu có proxy SOCKS5 thật → test ok.
- typecheck + build pass.

Kết thúc: PROGRESS.md (ghi loại proxy nào đã test thật được, loại nào chưa), commit "feat(S12): proxy tester".
```
