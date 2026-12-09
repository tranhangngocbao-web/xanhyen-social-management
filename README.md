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


## Bản 3 (12/2026)
- Bắt buộc đăng nhập Firebase (dự án xanhyen-pms-2026). Quản trị = tranhangngocbao@gmail.com hoặc user PMS có role admin.
- 4 trang: Kết quả · Kế hoạch (mục tiêu tháng chia 4 tuần + công việc theo tuần) · Content plan (chờ mẫu) · Chỉ số bài đăng.
- Dữ liệu dùng chung trên Firestore: social_months, social_tasks, social_tiktok, social_members, social_daily (ảnh chụp số người theo dõi mỗi ngày).
- Bản demo cũ: /v2-demo.html
