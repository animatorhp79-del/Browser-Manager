# Hướng dẫn dùng bộ prompt (dành cho bạn, không phải cho AI)

## Cấu trúc
```
AGENTS.md            ← luật cho AI (AI tự đọc)
REVIEW.md            ← kết quả review SPEC + quyết định ghi đè
PROGRESS.md          ← tiến độ + ghi chú bàn giao (AI cập nhật sau mỗi lát)
SPEC.md, UI_SPEC.md  ← đặc tả gốc
prompts/
  00_HUONG_DAN.md        ← file này
  00_BAT_DAU_PHIEN.md    ← dán ĐẦU TIÊN mỗi khi mở chat mới / đổi tài khoản
  S01_...md → S20_...md  ← mỗi file = 1 lát
  99_REVIEW_LAT.md       ← nhờ AI (khác) review lát vừa xong
  98_SUA_LOI.md          ← khi lát bị lỗi / build fail
```

## Quy trình chuẩn cho mỗi lát
1. Mở chat mới với Muse AI (hoặc AI bất kỳ) đang trỏ vào thư mục dự án.
2. Dán nội dung `00_BAT_DAU_PHIEN.md`.
3. Dán nội dung file lát tiếp theo (xem `PROGRESS.md` cột Trạng thái).
4. Khi AI báo xong: tự chạy `npm run dev`, làm theo mục **"Kiểm tra thủ công"** trong prompt lát.
5. (Khuyến nghị) Dán `99_REVIEW_LAT.md` cho một AI khác hoặc cho mình để review.
6. Nếu OK → chuyển lát tiếp. Nếu lỗi → dùng `98_SUA_LOI.md`.

## Khi đổi tài khoản AI giữa chừng một lát
- Nếu AI cũ chưa kịp cập nhật `PROGRESS.md`: chạy `git status` + `git diff --stat` để xem đã sửa gì.
- Cách an toàn nhất: `git stash` (hoặc `git checkout .`) để quay về commit cuối của lát trước, rồi làm lại lát đó từ đầu với tài khoản mới.
- Cách tiết kiệm: giữ thay đổi, dán `00_BAT_DAU_PHIEN.md` + prompt lát + câu: *"Lát này đã làm dở, hãy chạy `git diff` để xem phần đã làm, rồi hoàn thành phần còn lại."*

## Mẹo
- Mỗi lát được thiết kế để **1 phiên chat** làm xong (khoảng 3–10 file).
- Đừng gộp nhiều lát vào 1 chat — AI dễ "quên" luật ở cuối chat dài.
- Lát S14, S15, S16 đụng hệ thống thật (mở browser, process) → nên test kỹ trên máy thật, đừng chỉ tin AI báo "đã xong".
- Nhánh git: có thể tạo nhánh `slice/Sxx` cho mỗi lát rồi merge vào `main` khi review xong.
