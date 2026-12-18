# S09 — Profile service (main) + IPC

```
LÁT S09: Nghiệp vụ profile phía main.

Đọc: SPEC.md 6.2. REVIEW.md A5 (D5), C8. src/main/db/repos/profiles.repo.ts, src/shared/*.

Việc cần làm:
1. src/main/services/prefs-manager.ts:
   - readPreferences(userDataDir) → object ({} nếu không có / JSON hỏng — khi hỏng thì backup thành Preferences.bak).
   - mergePreferences(userDataDir, patch) deep-merge rồi ghi atomically (ghi file .tmp rồi rename).
   - setGeolocationBlocked(userDataDir, blocked): blocked → profile.default_content_setting_values.geolocation = 2; không → xoá key đó (D5).
2. src/main/services/profile-service.ts:
   - createProfile(input): validate (shared/validation) → kiểm tra browserId hợp lệ → id = uuid v4 → userDataDir = getProfileDir(browserId, id) → mkdirSync recursive (lỗi EPERM/EACCES → AppError DIR_PERMISSION_DENIED) → nếu blockLocationDefault → setGeolocationBlocked(true) → insert DB. Nếu insert lỗi → xoá thư mục vừa tạo (rollback).
   - updateProfile(id, patch): validate, không cho đổi browserId/userDataDir; proxyId phải tồn tại hoặc null (PROXY_NOT_FOUND).
   - deleteProfile(id): nếu đang chạy → PROFILE_IS_RUNNING (tạm dùng một hàm isProfileRunning được inject/đăng ký từ ngoài, mặc định trả false — S15 sẽ nối process monitor). rmSync recursive force (bắt lỗi EBUSY → thử lại 3 lần cách 500ms → vẫn lỗi thì DIR_PERMISSION_DENIED). Xoá DB SAU KHI xoá thư mục thành công. Kiểm tra an toàn: chỉ xoá nếu userDataDir nằm BÊN TRONG getProfilesBaseDir() (chống xoá nhầm).
   - listProfiles(filter), getProfile(id).
   - Không lọc status ở đây (status là chuyện của process monitor; renderer tự lọc).
3. Nối IPC profiles:list/get/create/update/delete trong src/main/ipc/index.ts (launch/close/statuses vẫn stub tới S14/S15).
4. Không cần test framework; viết file scripts/dev-check-profiles.md mô tả cách test tay qua DevTools:
   await window.api.profiles.create({name:'Test 1', browserId:'chrome', notes:'abc', blockLocationDefault:true}) v.v.

Kiểm tra (qua DevTools console):
- create → trả Profile, thư mục userData/profiles/chrome/<uuid> tồn tại, Default/Preferences có geolocation=2.
- create với name rỗng → lỗi VALIDATION_ERROR field name.
- update notes → đổi updatedAt.
- delete → thư mục biến mất, DB mất record.
- typecheck + build pass.

Kết thúc: PROGRESS.md, commit "feat(S09): profile service + ipc".
```
