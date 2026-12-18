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
   - createProxy(input: ProxyInput): validate → trim host, lowercase type → password có giá trị thì mã hoá → insert → trả toPublicProxy.
   - updateProxy(id, input): password undefined/'' = giữ nguyên; password có giá trị = mã hoá mới; clearPassword=true = set NULL. Đổi host/port/type/auth → xoá kết quả test cũ (last_test_* = NULL).
   - deleteProxy(id): FK ON DELETE SET NULL đã lo profiles; trả về số profile bị ảnh hưởng (đếm trước khi xoá) để renderer báo.
   - listProxies(), getProxyPublic(id).
   - Hàm NỘI BỘ (không expose IPC): getProxyWithSecret(id) → { ...proxy, password: string|null } — dùng cho launcher và test.
   - Chuẩn bị export countProfilesUsingProxy(id).
3. IPC proxies:list/create/update/delete thật (test vẫn stub tới S12). delete trả { affectedProfiles: number } — cập nhật type Api + preload cho khớp.
4. Đảm bảo KHÔNG có đường nào gửi password_enc hoặc password giải mã sang renderer (grep lại toàn bộ src/main/ipc).

Kiểm tra (DevTools):
- create proxy có password → list trả hasPassword:true, không có trường password.
- Mở file DB bằng công cụ SQLite → cột password_enc là base64, không thấy plaintext.
- update không gửi password → hasPassword vẫn true; clearPassword → false.
- Gán proxy cho profile (profiles.update) rồi xoá proxy → profile.proxyId = null, affectedProfiles=1.
- typecheck + build pass.

Kết thúc: PROGRESS.md, commit "feat(S11): proxy service + safeStorage".
```
