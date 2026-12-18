# S09 — Profile service (main) + IPC

```
LÁT S09: Nghiệp vụ profile phía main.

Đọc: SPEC.md 6.2. REVIEW.md A5 (D5), C8. src/main/db/repos/profiles.repo.ts, src/shared/*.

⚠ SPEC SAI / bẫy (làm theo prompt này):
- ID: dùng `crypto.randomUUID()` từ 'node:crypto' (REVIEW D11), KHÔNG dùng thư viện uuid; gỡ uuid và @types/uuid khỏi package.json nếu không còn chỗ nào dùng.
- Thời gian createdAt/updatedAt: `new Date().toISOString()` (AGENTS 4b.1).
- Validate: `validateCreateProfileInput` / `validateUpdateProfileInput` (nhận unknown) từ src/shared/validation.ts.
- Kiểm tra "nằm trong thư mục profiles" bằng path.relative, KHÔNG startsWith (".../profiles2/..." sẽ lọt) — AGENTS 4b.5.

Việc cần làm:
1. src/main/services/prefs-manager.ts:
   - readPreferences(userDataDir) → object ({} nếu không có / JSON hỏng — khi hỏng thì backup thành Preferences.bak).
   - mergePreferences(userDataDir, patch) deep-merge rồi ghi atomically (ghi file .tmp rồi rename; rename lỗi EPERM/EBUSY → thử lại 3 lần cách 200ms). Tự tạo thư mục `Default` nếu chưa có. Deep-merge: chỉ merge object thường, mảng thì thay nguyên; patch giá trị `undefined` = xoá key (dùng cho D5).
   - Chỉ được ghi Preferences khi profile KHÔNG chạy (Chrome ghi đè file khi thoát) — launcher S14 đảm bảo; ghi chú điều này trong code.
   - setGeolocationBlocked(userDataDir, blocked): blocked → profile.default_content_setting_values.geolocation = 2; không → xoá key đó (D5).
2. src/main/services/profile-service.ts:
   - createProfile(input): validate (shared/validation) → proxyId (nếu có) phải tồn tại (PROXY_NOT_FOUND) → trim name → id = crypto.randomUUID() → userDataDir = getProfileDir(browserId, id) → mkdirSync recursive (lỗi EPERM/EACCES → AppError DIR_PERMISSION_DENIED) → nếu blockLocationDefault → setGeolocationBlocked(true) → insert DB. Nếu insert lỗi → xoá thư mục vừa tạo (rollback).
   - updateProfile(id, patch): validate, không cho đổi browserId/userDataDir; proxyId phải tồn tại hoặc null (PROXY_NOT_FOUND).
   - deleteProfile(id): nếu đang chạy → PROFILE_IS_RUNNING (tạm dùng một hàm isProfileRunning được inject/đăng ký từ ngoài, mặc định trả false — S15 sẽ nối process monitor). rmSync recursive force (bắt lỗi EBUSY → thử lại 3 lần cách 500ms → vẫn lỗi thì DIR_PERMISSION_DENIED). Xoá DB SAU KHI xoá thư mục thành công. Kiểm tra an toàn: chỉ xoá nếu userDataDir nằm BÊN TRONG getProfilesBaseDir() (chống xoá nhầm).
   - listProfiles(filter), getProfile(id).
   - Không lọc status ở đây (status là chuyện của process monitor; renderer tự lọc).
3. Nối IPC profiles:list/get/create/update/delete trong src/main/ipc/index.ts (launch/close/statuses vẫn stub tới S14/S15).
4. Không cần test framework; viết file scripts/dev-check-profiles.md mô tả cách test tay qua DevTools:
   await window.api.profiles.create({name:'Test 1', browserId:'chrome', notes:'abc', blockLocationDefault:true}) v.v.

Kiểm tra (qua DevTools console) — chạy và ghi kết quả từng dòng:
- create → trả Profile, thư mục userData/profiles/chrome/<uuid> tồn tại, Default/Preferences có geolocation=2.
- create với name rỗng → lỗi VALIDATION_ERROR field name.
- update notes → đổi updatedAt.
- delete → thư mục biến mất, DB mất record.
- Lỗi: create { name: 123, browserId:'chrome' } → VALIDATION_ERROR field name; create browserId 'firefox' → field browserId; create proxyId không tồn tại → PROXY_NOT_FOUND.
- Lỗi: update id không tồn tại → PROFILE_NOT_FOUND; update { browserId:'edge' } → VALIDATION_ERROR field browserId.
- Lỗi: delete id không tồn tại → PROFILE_NOT_FOUND.
- Biên: mở 1 file bất kỳ trong thư mục profile bằng Notepad/Explorer cho khoá file → delete → báo lỗi DIR_PERMISSION_DENIED sau khi thử lại, record DB CÒN NGUYÊN.
- Biên: sửa tay user_data_dir trong DB thành thư mục ngoài profiles (vd C:\Temp\x) → delete KHÔNG xoá thư mục đó (an toàn) và báo lỗi.
- Biên: tên profile có dấu + emoji "Công việc 🚀" lưu và đọc lại đúng.
- createdAt có dạng "....Z".
- typecheck + build pass.

Kết thúc: PROGRESS.md, commit "feat(S09): profile service + ipc".
```
