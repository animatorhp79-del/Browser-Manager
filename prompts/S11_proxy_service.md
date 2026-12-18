# S11 — Proxy service (main) + mã hoá

```
LÁT S11: Nghiệp vụ proxy phía main.

Đọc: SPEC.md 6.6 (phần CRUD + encryption). REVIEW.md A7 (D7), C8. src/main/db/repos/proxies.repo.ts.

Việc cần làm:
1. src/main/utils/crypto.ts:
   - isEncryptionAvailable() = safeStorage.isEncryptionAvailable() (chỉ gọi sau app ready).
   - encryptPassword(plain) → base64; nếu không khả dụng → AppError ENCRYPTION_UNAVAILABLE.
   - decryptPassword(enc) → string; lỗi giải mã (ví dụ copy DB sang máy khác) → trả null + log warn (không crash).
2. src/main/services/proxy-service.ts:
   - Chuẩn hoá TRƯỚC khi validate: trim name/host/username; username '' → null; password '' → coi như undefined (giữ nguyên). KHÔNG tự lowercase type — validation đòi đúng giá trị trong PROXY_TYPES.
   - createProxy(input: unknown): chuẩn hoá → validateProxyInput → password có giá trị thì mã hoá → id = crypto.randomUUID(), createdAt/updatedAt = new Date().toISOString() → insert → trả toPublicProxy.
   - updateProxy(id, input): proxy không tồn tại → PROXY_NOT_FOUND. password undefined/'' = giữ nguyên; password có giá trị = mã hoá mới; clearPassword=true = set NULL (clearPassword thắng nếu gửi cả hai). Đổi host/port/type/username/password → xoá kết quả test cũ (last_test_* = NULL, thêm hàm clearTestResult vào proxies.repo).
   - Ghi chú trong code: sửa proxy khi có profile đang chạy dùng nó → profile đó vẫn dùng cấu hình cũ tới khi mở lại (S16 sẽ xử lý forwarder).
   - deleteProxy(id): không tồn tại → PROXY_NOT_FOUND. FK ON DELETE SET NULL đã lo profiles; đếm + xoá trong CÙNG 1 transaction; trả về số profile bị ảnh hưởng để renderer báo.
   - listProxies(), getProxyPublic(id).
   - Hàm NỘI BỘ (không expose IPC): getProxyWithSecret(id) → { ...proxy, password: string|null } — dùng cho launcher và test.
   - Chuẩn bị export countProfilesUsingProxy(id).
3. IPC proxies:list/create/update/delete thật (test vẫn stub tới S12). delete trả { affectedProfiles: number } — cập nhật type Api + preload cho khớp.
4. Đảm bảo KHÔNG có đường nào gửi password_enc hoặc password giải mã sang renderer (grep lại toàn bộ src/main/ipc). Không log object ProxyRowInternal / getProxyWithSecret nguyên khối (AGENTS 4b.10) — viết hàm redact nếu cần log.

Kiểm tra (DevTools) — ghi kết quả từng dòng:
- create proxy có password → list trả hasPassword:true, không có trường password.
- Mở file DB bằng công cụ SQLite → cột password_enc là base64, không thấy plaintext.
- update không gửi password → hasPassword vẫn true; clearPassword → false.
- Gán proxy cho profile (profiles.update) rồi xoá proxy → profile.proxyId = null, affectedProfiles=1.
- Lỗi: create { name:'p', type:'HTTP', host:'1.2.3.4', port:8080 } → VALIDATION_ERROR field type (không tự sửa); port 70000 → field port; host "  1.2.3.4  " → được trim, lưu "1.2.3.4".
- Lỗi: update/delete id không tồn tại → PROXY_NOT_FOUND.
- Biên: password có dấu và ký tự đặc biệt "mậtKhẩu@:/#%" → lưu, sau đó getProxyWithSecret (gọi tạm trong script dev) trả đúng y nguyên.
- Biên: sửa base64 trong DB thành rác → list vẫn chạy, decrypt trả null + log warn, app không crash.
- grep "password" trong file log app.log → không thấy mật khẩu thật.
- typecheck + build pass.

Kết thúc: PROGRESS.md, commit "feat(S11): proxy service + safeStorage".
```
