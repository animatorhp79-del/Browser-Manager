# 99 — Prompt review một lát vừa hoàn thành

Dùng cho một AI khác (hoặc cùng AI ở chat mới) để soát lại trước khi sang lát tiếp. Thay `Sxx` bằng lát cần review.

```
Bạn là reviewer khó tính cho dự án "Browser Profile Manager". Nhiệm vụ: REVIEW lát Sxx vừa hoàn thành — KHÔNG viết tính năng mới.

Đọc theo thứ tự: AGENTS.md, REVIEW.md, PROGRESS.md (ghi chú bàn giao Sxx), prompts/Sxx_*.md (yêu cầu gốc của lát).
Xem thay đổi: `git log --oneline -5` và `git show --stat HEAD`, rồi `git diff HEAD~1` (hoặc diff giữa commit trước lát và commit lát).

Kiểm tra và báo cáo theo 5 nhóm:
1. ĐỦ YÊU CẦU: từng gạch đầu dòng trong prompt lát — Đạt / Thiếu / Làm khác (trích file:dòng).
2. ĐÚNG QUYẾT ĐỊNH: có vi phạm REVIEW.md (D1–D7, B*, C*) hay AGENTS.md mục 4–5 không.
3. LỖI: bug logic, race condition, rò rỉ tài nguyên (listener/interval/process/server không dọn), xử lý lỗi thiếu, đường dẫn Windows, bảo mật (password, IPC whitelist, xoá thư mục ngoài phạm vi).
4. UI (nếu lát có UI): checklist UI_SPEC mục 10, hex hardcode, chuỗi tiếng Anh, a11y.
5. BÀN GIAO: PROGRESS.md đã cập nhật đủ chưa, commit message đúng chưa, typecheck/build có pass không (hãy chạy `npm run typecheck` và `npm run build`).

Định dạng trả lời:
- Kết luận: ĐẠT / ĐẠT CÓ ĐIỀU KIỆN / KHÔNG ĐẠT
- Danh sách vấn đề, xếp theo mức: [NGHIÊM TRỌNG] / [NÊN SỬA] / [GÓP Ý], mỗi mục có file:dòng + đề xuất sửa cụ thể.
- KHÔNG tự sửa code trừ khi tôi đồng ý.
```
