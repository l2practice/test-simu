# VIA: The Art of Travelling

PWA quản lý chuyến đi cá nhân: lịch trình, chuẩn bị, hành lý, giấy tờ, chi tiêu. VIA đọc Google Calendar của bạn để đề xuất sát với lịch thật. Giao diện có tiếng Việt và tiếng Anh, mở được khi không có mạng.

App nằm riêng trong `via/` và không dùng chung mã với IELTS Hub ở thư mục gốc.

## Chạy thử (không cần tài khoản nào)

```bash
cd via
npm install
npm run dev
```

Mở địa chỉ hiện ra, chọn **Xem chuyến đi mẫu**. Dữ liệu demo là dữ liệu bịa, chỉ nằm trong trình duyệt, tách hẳn khỏi dữ liệu thật. Muốn dùng thật, làm theo [docs/SETUP.md](docs/SETUP.md).

## Kiến trúc

```
Trình duyệt (React PWA, Vercel)
 ├─ Firebase Auth         đăng nhập Google
 ├─ Firestore             dữ liệu chuyến đi, có cache ngoại tuyến; rules chỉ cho chủ dữ liệu
 ├─ Open-Meteo, Wikipedia, open.er-api.com, OpenStreetMap    dữ liệu công khai, không cần khoá
 └─ Apps Script (gas/)    mọi thứ cần quyền riêng hoặc khoá bí mật
      ├─ Google Calendar, Sheets, Drive của chủ script
      ├─ Gemini, OpenWeather (khoá trong Script Properties)
      └─ trigger 5 phút/lần: gửi nhắc nhở qua FCM và email
```

**Vì sao không có API gateway trên Vercel.** Trình duyệt gọi thẳng Apps Script bằng POST `text/plain`, nên không có CORS preflight (thứ Apps Script không trả lời được). Mỗi lệnh kèm Firebase ID token, script xác minh token với Google rồi mới xử lý. Thêm một lớp trung gian chỉ thêm chỗ để hỏng.

## Google Calendar giúp gì

| VIA đọc | VIA đề xuất |
|---|---|
| Sự kiện "Du lịch …" cả ngày, chuyến bay từ Gmail | Tạo chuyến đi sẵn ngày, thành phố, múi giờ |
| Chuyến bay, khách sạn trong ngày đi | Thêm vào lịch trình sau khi bạn duyệt |
| Không thấy chuyến bay đi hoặc về | Cảnh báo thiếu vé |
| Lịch dạy, lịch họp trùng ngày đi | Danh sách buổi cần sắp xếp |
| Lịch sớm ngay sau ngày về | Cảnh báo về sát giờ |
| Khoảng trống trước ngày đi | Khung giờ làm từng việc chuẩn bị, bấm là đặt vào lịch |
| 6 tháng tới và ngày nghỉ lễ | Những đợt đi ít trùng lịch nhất |

Lớp đã huỷ `(OFF)`, sự kiện "Rảnh" và ngày nghỉ không bị tính là trùng. Mỗi lịch có vai trò (bận, du lịch, thông tin, bỏ qua) chỉnh được trong app. Sự kiện trong lịch chỉ lưu trên máy bạn, không ghi vào Firestore.

## Thư mục

```
src/screens   màn hình            src/motion   Photo Stack, Mosaic Field, VistaRail
src/lib       logic, dữ liệu      src/ui       thành phần dùng chung
src/locales   chuỗi EN/VI         src/sw.ts    service worker
gas/          backend Apps Script firebase/    rules và index Firestore
public/templates/via-trip-template.xlsx       mẫu nhập Google Sheets
tests/        kiểm thử            docs/        cài đặt, schema, danh sách kiểm tra
```

## Lệnh

| Lệnh | Việc |
|---|---|
| `npm run dev` / `npm run build` | chạy thử / build vào `dist/` |
| `npm test` | logic, nhập Sheets, backend Apps Script với dịch vụ giả lập |
| `npm run test:rules` | Firestore rules trên emulator (cần Java) |

## Tài liệu

- [Cài đặt từng bước](docs/SETUP.md): Firebase, Apps Script, Drive, Gemini, thời tiết, thông báo, Vercel
- [Schema Firestore](docs/SCHEMA.md)
- [Danh sách kiểm tra](docs/TESTING.md)

## Giới hạn cần biết

- Calendar, Sheets và tìm kiếm Drive chỉ dành cho **chủ của Apps Script**. Người được mời (`ALLOWED_EMAILS`) dùng được mọi phần còn lại, nhưng giấy tờ họ tải lên nằm trong Drive của chủ script.
- Thông báo khi app đã đóng cần cả FCM lẫn trigger. Trên iPhone phải **Thêm vào Màn hình chính** trước. Trigger chạy 5 phút một lần nên nhắc nhở có thể trễ vài phút.
- Dự báo thời tiết chỉ có trong khoảng 16 ngày. Xa hơn, app hiện số liệu cùng kỳ năm trước và ghi rõ đó không phải dự báo.
- Ảnh trong `public/photos` cắt từ ảnh mẫu thiết kế, độ phân giải thấp, chỉ để minh hoạ. Hãy thay bằng ảnh của bạn.

## Ghi công

VistaRail: MIT, Fragma UI contributors (giấy phép giữ trong `src/motion/VistaRail.tsx`). Phông Newsreader và Alegreya Sans: SIL OFL. Thời tiết: Open-Meteo (CC BY 4.0). Bản đồ: OpenStreetMap contributors. Bài giới thiệu: Wikipedia (CC BY-SA).
