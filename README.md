# Xanh Yên Social Management

Web app quản lý marketing mạng xã hội của Xanh Yên Staycation, dùng cho Trân và team marketing.

## 5 tab

1. **Kết quả**: phễu KPI (lượt xem → tương tác → tin nhắn → booking) so với mục tiêu, điểm từng thành viên, chốt tháng.
2. **Kế hoạch tháng**: sơ đồ cây Mục đích → Mục tiêu KPI → Công việc.
3. **Nội dung**: content plan & lịch đăng bài; chỉ số từng bài đăng.
4. **Chỉ số tháng**: số liệu theo kênh Facebook, Instagram, TikTok, Zalo; tin nhắn theo ngày / tuần / tháng.
5. **Cài đặt**: phân quyền từng người theo từng tab (Ẩn / Xem / Sửa phần của mình / Sửa tất cả), kết nối dữ liệu.

## Trạng thái

Bản hiện tại là **bản demo chạy bằng dữ liệu mẫu**, lưu tạm trên trình duyệt của từng người.
Giao diện cùng bộ màu, font và kiểu menu với PMS Xanh Yên.

## Bước tiếp theo

- Đăng nhập bằng tài khoản PMS (cùng Firebase).
- Lưu kế hoạch, công việc, bài đăng lên Firestore để cả team dùng chung.
- Tin nhắn thật từ Pancake qua `/api/pancake-stats` (đã làm ở PMS, nhánh `thong-ke-tin-nhan`).
- Lượt xem, tương tác thật từ Meta API (Facebook + Instagram); TikTok nhập tay.
- Booking theo "Nguồn khách" đọc từ PMS.

## Deploy

Trang tĩnh, Vercel deploy tự động mỗi khi có commit mới trên nhánh `main`.
