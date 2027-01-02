# Danh sách kiểm tra

## Tự động

- [ ] `npm run typecheck`, `npm test`, `npm run test:rules`, `npm run build` đều qua

## Sau khi nối tài khoản thật

Những mục này cần tài khoản của bạn nên chưa chạy được trong lúc phát triển.

**Đăng nhập và quyền**
- [ ] Đăng nhập Google trên tên miền Vercel, trên điện thoại và máy tính
- [ ] Tài khoản ngoài `ALLOWED_EMAILS` bị từ chối ở Calendar, Drive và AI
- [ ] Mở file trong `VIA Documents` bằng cửa sổ ẩn danh: Google báo không có quyền

**Google Calendar**
- [ ] Danh sách lịch khớp với Google Calendar, vai trò đoán đúng
- [ ] Chuyến đi trong lịch hiện ở *Chuyến đi của tôi*, đúng ngày và thành phố
- [ ] Lớp có `(OFF)` không bị tính là trùng
- [ ] Đặt một việc chuẩn bị vào lịch: sự kiện xuất hiện đúng giờ
- [ ] Đồng bộ lịch trình, đổi giờ một hoạt động, đồng bộ lại: sự kiện cũ đổi giờ, không có bản thứ hai
- [ ] Xoá hoạt động rồi đồng bộ: chỉ bản sao của VIA biến mất

**Giấy tờ**
- [ ] Tải PDF, ảnh chụp và ảnh cắt; vé tự nối đúng hoạt động
- [ ] Mở mã QR của vé, màn hình đủ sáng để quét
- [ ] Hộ chiếu không gửi cho Gemini khi công tắc riêng đang tắt
- [ ] Nhập một file từ Drive

**Sheets**
- [ ] Tạo mẫu, điền, dán liên kết, nhập
- [ ] Sửa một ô trong Sheet và một ô khác trong app, nhập lại: cả hai được giữ

**AI, thời tiết, cẩm nang**
- [ ] Hỏi trợ lý, áp dụng một đề xuất, rồi hoàn tác
- [ ] Cẩm nang có nguồn cho giờ mở cửa; không có nguồn thì ghi cần kiểm tra lại
- [ ] Thời tiết hiện nhà cung cấp và giờ cập nhật

**Ngoại tuyến và cài đặt app**
- [ ] Cài lên Màn hình chính (iPhone: Safari > Chia sẻ > Thêm vào MH chính)
- [ ] Bật chế độ máy bay: Hôm nay, Lịch trình, vé đã lưu, Khẩn cấp vẫn mở
- [ ] Sửa khi ngoại tuyến, có mạng lại thì thiết bị khác thấy thay đổi

**Nhắc nhở**
- [ ] Đặt hoạt động sau 30 phút, đóng app: thông báo đến (trễ tối đa khoảng 5 phút)
- [ ] Bấm thông báo mở đúng trang

**Xoá dữ liệu**
- [ ] Cài đặt > Xoá toàn bộ dữ liệu: Firestore và file trong `VIA Documents` đều hết
