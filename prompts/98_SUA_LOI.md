# 98 — Prompt sửa lỗi

## A. Sửa theo kết quả review
```
Đọc AGENTS.md, REVIEW.md, PROGRESS.md. Dưới đây là kết quả review lát Sxx. Hãy sửa các mục [NGHIÊM TRỌNG] và [NÊN SỬA]; mục [GÓP Ý] chỉ sửa nếu nhỏ và an toàn.
Không mở rộng phạm vi ngoài lát Sxx. Sửa xong: typecheck + build pass, thêm dòng vào ghi chú bàn giao Sxx trong PROGRESS.md ("Đã sửa theo review: ..."), commit "fix(Sxx): <mô tả>".

<DÁN KẾT QUẢ REVIEW VÀO ĐÂY>
```

## B. Sửa lỗi tôi tự phát hiện khi chạy app
```
Đọc AGENTS.md, REVIEW.md, PROGRESS.md. Tôi gặp lỗi sau khi chạy app (lát gần nhất: Sxx).

Mô tả: <làm gì → mong đợi gì → thực tế thấy gì>
Log / lỗi console: <dán vào đây; log main nằm ở %APPDATA%\Browser Manager\logs\app.log hoặc terminal chạy npm run dev>
Ảnh chụp: <nếu có>

Yêu cầu:
1. Tìm nguyên nhân gốc trước, giải thích ngắn cho tôi.
2. Sửa tối thiểu, không refactor ngoài phạm vi.
3. typecheck + build pass, ghi vào PROGRESS.md (mục Lỗi đã biết → đánh dấu đã sửa), commit "fix: <mô tả>".
```

## C. Build / typecheck fail
```
Đọc AGENTS.md. `npm run typecheck` (hoặc `npm run build`) đang lỗi. Hãy chạy lại lệnh, đọc toàn bộ lỗi, sửa từng lỗi theo đúng kiểu dữ liệu trong src/shared (không dùng any, không @ts-ignore). Xong thì chạy lại tới khi pass, commit "fix: typecheck".
```

## D. Tiếp tục lát đang làm dở (đổi tài khoản giữa chừng)
```
Lát Sxx đang làm dở bởi phiên AI trước, chưa commit. Hãy:
1. Chạy `git status` và `git diff` để xem phần đã làm.
2. So với prompts/Sxx_*.md, liệt kê phần đã xong và phần còn thiếu — báo tôi trước.
3. Sau khi tôi đồng ý, hoàn thành phần còn lại theo đúng prompt lát, rồi kết thúc lát như bình thường.
```
