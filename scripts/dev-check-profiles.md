# Kiểm tra tay Profile service (S09) qua DevTools

Chạy app dev (`npm run dev`), mở DevTools (F12) → tab Console, gõ lần lượt.
Mọi lệnh đều là `await window.api.profiles.*` — lỗi trả về object
`{ name: 'AppError', code, params }`.

## Tạo / đọc / sửa / xoá

```js
// Tạo profile chặn vị trí → trả Profile đầy đủ (id uuid, createdAt dạng ...Z)
const p = await window.api.profiles.create({
  name: 'Test 1',
  browserId: 'chrome',
  notes: 'abc',
  blockLocationDefault: true
})
p.userDataDir // ...\profiles\chrome\<uuid> — mở thư mục này kiểm tra
              // Default\Preferences có "geolocation": 2

await window.api.profiles.list()                        // chứa Test 1
await window.api.profiles.list({ browserId: 'chrome' }) // lọc theo trình duyệt
await window.api.profiles.list({ search: 'test' })      // tìm không dấu cũng khớp
await window.api.profiles.get(p.id)                     // đọc lại 1 profile
await window.api.profiles.get('khong-co')               // → null

await window.api.profiles.update(p.id, { notes: 'ghi chú mới' }) // updatedAt đổi
await window.api.profiles.delete(p.id)                  // thư mục + record biến mất
```

## Tên có dấu + emoji

```js
const p2 = await window.api.profiles.create({ name: 'Công việc 🚀', browserId: 'edge' })
;(await window.api.profiles.get(p2.id)).name // 'Công việc 🚀'
await window.api.profiles.delete(p2.id)
```

## Các trường hợp lỗi (đều reject với code tương ứng)

```js
await window.api.profiles.create({ name: '', browserId: 'chrome' })
// VALIDATION_ERROR, params.field = 'name'

await window.api.profiles.create({ name: 123, browserId: 'chrome' })
// VALIDATION_ERROR, params.field = 'name'

await window.api.profiles.create({ name: 'X', browserId: 'firefox' })
// VALIDATION_ERROR, params.field = 'browserId'

await window.api.profiles.create({ name: 'X', browserId: 'chrome', proxyId: 'khong-co' })
// PROXY_NOT_FOUND

await window.api.profiles.update('khong-co', { notes: 'x' })
// PROFILE_NOT_FOUND

await window.api.profiles.update(p.id, { browserId: 'edge' })
// VALIDATION_ERROR, params.field = 'browserId' (không cho đổi trình duyệt)

await window.api.profiles.delete('khong-co')
// PROFILE_NOT_FOUND
```

## Chưa làm ở S09 (stub, sẽ làm S14/S15)

```js
await window.api.profiles.launch({ profileId: p.id, incognito: false, blockLocation: true })
// UNKNOWN 'Chưa triển khai' — launcher ở S14
await window.api.profiles.statuses() // UNKNOWN — process monitor ở S15
```

## Kiểm tra tự động

`scripts/dev/s09-run.ps1` chạy toàn bộ ca kiểm tra của prompt S09 (kể cả khoá
file và user_data_dir ngoài thư mục profiles) với thư mục dữ liệu tạm,
không đụng DB thật. Cần `npm run build` trước:

```powershell
powershell -File scripts\dev\s09-run.ps1
```
