# S20 — Nghiệm thu theo Acceptance Criteria

```
LÁT S20: Kiểm thử nghiệm thu toàn bộ và sửa lỗi còn lại. KHÔNG thêm tính năng.

Đọc: SPEC.md mục 10 (Acceptance Criteria). PROGRESS.md mục "Lỗi đã biết / nợ kỹ thuật" và "Lệch spec đã chấp nhận".

Việc cần làm:
1. Tạo file ACCEPTANCE.md: bảng từng tiêu chí của SPEC §10 + các tiêu chí bổ sung dưới đây, cột: Tiêu chí | Cách test (từng bước cụ thể) | Kết quả (Đạt/Không đạt/Chưa test) | Ghi chú.
   Tiêu chí bổ sung:
   - Proxy SOCKS5 có auth hoạt động (D1).
   - Profile mồ côi sau khi restart app được nhận diện đúng.
   - Chrome cá nhân của người dùng không bị nhận nhầm.
   - Đường dẫn có dấu cách hoạt động.
   - Đóng profile êm (không bị "khôi phục trang").
   - Password proxy không xuất hiện plaintext trong DB, log, hay DevTools renderer.
   - Mở app lần 2 → focus cửa sổ cũ.
   - 100 profile vẫn mượt.
   - Proxy auth chạy qua local forwarder (REVIEW D1) — thay cho tiêu chí "qua extension" của SPEC §10.
   - Không lộ IP thật qua WebRTC khi dùng proxy (D13).
   - Tìm kiếm tiếng Việt có dấu/không dấu (D2 sửa).
   - Thời gian hiển thị đúng giờ Việt Nam (D8).
   - User Windows có tên có dấu (C:\Users\Phúc) vẫn nhận diện trạng thái đúng (D9).
   - Mọi mục AGENTS 4b được tuân thủ (grep như S18).
2. Với những mục AI tự kiểm tra được (code review, grep, logic), tự đánh giá và ghi kết quả.
   Với những mục cần người thật thao tác (mở browser, proxy thật, cài trên máy sạch), ghi "Chưa test — cần người dùng" và mô tả bước test rõ ràng để tôi làm.
3. Sửa mọi lỗi phát hiện được trong phạm vi nhỏ; lỗi lớn → ghi vào PROGRESS.md và báo tôi, không tự refactor lớn.
4. Cập nhật version nếu có sửa sau khi đóng gói → build lại bộ cài.

Kết thúc: PROGRESS.md (S20 [x] chỉ khi mọi tiêu chí Đạt hoặc đã được tôi chấp nhận), commit "test(S20): acceptance".
```
