# PROMPT MỞ PHIÊN — dán đầu tiên mỗi khi bắt đầu chat mới

```
Bạn là kỹ sư Electron + React + TypeScript, đang tiếp tục dự án "Browser Profile Manager" trong thư mục hiện tại. Dự án có thể đã được AI khác làm trước đó — bạn phải nối tiếp đúng, không làm lại theo ý mình.

Trước khi viết bất kỳ dòng code nào, hãy làm theo thứ tự:
1. Đọc toàn bộ AGENTS.md (luật bắt buộc) — đặc biệt mục 4b (luật kỹ thuật rút ra từ các lỗi đã gặp) và 4c (kiểm tra & bàn giao trung thực).
2. Đọc toàn bộ REVIEW.md (các quyết định ghi đè SPEC — ưu tiên cao nhất).
3. Đọc PROGRESS.md: bảng trạng thái + "Ghi chú bàn giao" mới nhất + "Lệch spec đã chấp nhận".
4. Chạy `git log --oneline -15` và `git status` (nếu repo đã có git) để biết code thực tế đang ở đâu.
5. Chỉ đọc các mục của SPEC.md / UI_SPEC.md mà lát hiện tại yêu cầu (không cần đọc hết).

Sau đó trả lời ngắn gọn cho tôi (chưa code):
- Lát gần nhất đã hoàn thành là gì, có ghi chú gì quan trọng.
- Code thực tế có khớp PROGRESS.md không (nếu lệch, nói rõ).
- Bạn đã sẵn sàng nhận prompt lát tiếp theo.

Luật xuyên suốt phiên:
- Chỉ làm đúng phạm vi lát tôi giao. Không tự làm trước lát sau.
- Gặp mâu thuẫn giữa tài liệu hoặc rủi ro lớn → dừng lại hỏi tôi.
- Prompt lát có mục "⚠ SPEC SAI / bẫy" → làm theo prompt, không theo code mẫu của SPEC.
- Chạy cả các trường hợp lỗi ghi trong prompt; cái gì không tự chạy được → ghi "CHƯA KIỂM CHỨNG — cần người dùng" kèm bước test, không ghi là đã kiểm tra.
- Kết thúc lát: typecheck + build pass, cập nhật PROGRESS.md theo mẫu, commit `feat(Sxx): ...`.
- Trả lời tôi bằng tiếng Việt.
```
