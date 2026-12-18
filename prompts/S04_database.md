# S04 — Database + migrations + repositories

```
LÁT S04: Tầng dữ liệu SQLite.

Đọc: SPEC.md mục 5. REVIEW.md mục A2 (D2 — BỎ FTS5), C2, C3, A7.

Việc cần làm:
1. src/main/utils/paths.ts: getUserDataDir(), getDbPath() = userData/browser-manager.db, getProfilesBaseDir() = userData/profiles, getProfileDir(browserId, id).
2. src/main/utils/log.ts: info/warn/error ghi console + file userData/logs/app.log (append, xoay vòng đơn giản khi > 5MB).
3. src/main/db/index.ts: openDb() singleton better-sqlite3, PRAGMA journal_mode=WAL, foreign_keys=ON. Nếu mở lỗi do file hỏng → đổi tên file cũ thành .corrupt-<timestamp>, tạo DB mới, ghi log, đặt cờ để renderer hiện thông báo DB_CORRUPTED (lưu vào biến export getStartupWarnings()).
4. src/main/db/migrations.ts: mảng migrations theo PRAGMA user_version.
   - Migration 1: bảng browsers, proxies, profiles, index (đúng SPEC §5 NHƯNG không có profiles_fts và trigger), bảng settings(key PK, value TEXT), seed 3 browser.
     Bảng proxies THÊM cột `last_test_latency_ms INTEGER` (SPEC §5 thiếu; kiểu ProxyLastTest có latencyMs).
   - Chạy trong transaction; mỗi migration tăng user_version.
5. src/main/db/repos/: 
   - browsers.repo.ts: list(), get(id), upsertDetection(info)
   - profiles.repo.ts: list(filter: browserId?/search? — LIKE trên name, notes, ORDER BY created_at DESC), get(id), insert(row), update(id, patch) (tự set updated_at), delete(id), setLastLaunched(id), countByBrowser()
   - proxies.repo.ts: list(), get(id) (trả cả password_enc — CHỈ dùng nội bộ main), insert, update, delete, setTestResult(id, result) (ghi cả last_test_latency_ms)
   - settings.repo.ts: get<T>(key, default), set(key, value) (JSON.stringify)
   - Dữ liệu từ IPC kiểm bằng hàm trong src/shared/validation.ts: validateCreateProfileInput / validateUpdateProfileInput / validateProxyInput (repo không tự validate, service S09/S11 gọi).
   - Mapper snake_case (DB) ↔ camelCase (types) tập trung trong từng repo. Hàm toPublicProxy(row) → kiểu Proxy (hasPassword, KHÔNG password).
6. Gọi openDb() + migrate khi app.whenReady() trong src/main/index.ts, log số lượng browser/profile/proxy.

Không làm: IPC, service nghiệp vụ, tạo thư mục profile.

Kiểm tra:
- npm run dev: log thấy "DB ready, user_version=1, browsers=3".
- Chạy lại lần 2 không lỗi, không seed trùng.
- Xoá file DB → chạy lại tạo mới bình thường.
- typecheck + build pass.

Kết thúc: cập nhật PROGRESS.md (ghi rõ đường dẫn DB thực tế), commit "feat(S04): sqlite db, migrations, repos".
```
