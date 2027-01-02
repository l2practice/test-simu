# Cài đặt VIA

Làm theo thứ tự. Dùng **một tài khoản Google** cho tất cả các bước: chính là tài khoản có Google Calendar bạn muốn nối.

Bạn sẽ cần: tài khoản Google, tài khoản Vercel, và (nếu dùng trợ lý AI) khoá Gemini.

## 1. Firebase

1. Vào [Firebase console](https://console.firebase.google.com) và tạo **project mới**. Đừng dùng chung project với IELTS Hub: rules của hai app khác nhau và sẽ ghi đè lên nhau.
2. **Authentication > Sign-in method**: bật **Google**.
3. **Firestore Database > Create database**: chế độ production, vùng `asia-southeast1` (Singapore).
4. **Project settings > General > Your apps**: thêm app Web. Giữ lại `apiKey`, `authDomain`, `projectId`, `appId`, `messagingSenderId` cho bước 5.
5. Đưa rules và index lên:

   ```bash
   cd via
   npx firebase-tools login
   npx firebase-tools deploy --only firestore --project ID_PROJECT_CUA_BAN
   ```

   Không dùng dòng lệnh thì dán `firebase/firestore.rules` vào **Firestore > Rules**, rồi tạo một index ở **Indexes > Composite**: collection ID `reminders`, phạm vi **Collection group**, trường `status` tăng dần và `fireAt` tăng dần.

## 2. Apps Script

1. Vào [script.google.com](https://script.google.com) và tạo project mới tên `VIA backend`.
2. **Project Settings**: bật *Show "appsscript.json" manifest file in editor*.
3. Dán nội dung `gas/appsscript.json` và tạo 5 file script: `Code`, `Calendar`, `Files`, `Ai`, `Reminders`, dán từ thư mục `gas/`. Manifest tự bật Calendar API và Drive API.
4. **Project Settings > Script Properties**, thêm:

   | Tên | Bắt buộc | Giá trị |
   |---|---|---|
   | `FIREBASE_PROJECT_ID` | có | `projectId` ở bước 1 |
   | `FIREBASE_API_KEY` | có | `apiKey` ở bước 1 |
   | `GEMINI_API_KEY` | cho AI | xem bước 3 |
   | `GEMINI_MODEL` | không | mặc định `gemini-flash-latest` |
   | `OPENWEATHER_API_KEY` | không | xem bước 4 |
   | `ALLOWED_EMAILS` | không | người được mời, cách nhau bằng dấu phẩy. Để trống thì chỉ mình bạn dùng được |
   | `APP_URL` | nên có | địa chỉ Vercel, để email nhắc nhở có liên kết |

5. Chọn hàm `setup` rồi bấm **Run**, và cấp quyền. Google sẽ báo "ứng dụng chưa được xác minh" vì đây là script của chính bạn: chọn **Advanced > Go to VIA backend**. `setup` tạo thư mục Drive, thử kết nối Firestore và bật trigger nhắc nhở 5 phút.
6. **Deploy > New deployment > Web app**: *Execute as* **Me**, *Who has access* **Anyone**. Chép URL kết thúc bằng `/exec`.

   "Anyone" là bắt buộc để trình duyệt gọi được. Mọi lệnh vẫn phải có ID token hợp lệ của email trong danh sách cho phép, nếu không script từ chối.

Khi sửa mã sau này: **Deploy > Manage deployments > Edit > New version**. Tạo deployment mới sẽ đổi URL.

**Quyền được xin:** Calendar (đọc lịch, ghi sự kiện của VIA), Drive (thư mục giấy tờ, tìm và nhập file), Sheets (nhập và xuất), gửi email (nhắc nhở), Google Cloud (đọc Firestore và gửi thông báo đẩy).

**Drive.** Giấy tờ nằm trong thư mục riêng `VIA Documents`. Không file nào được chia sẻ hay công khai: app nhận nội dung qua script, sau khi kiểm tra đúng chủ. Đừng bật chia sẻ cho thư mục này.

## 3. Gemini (không bắt buộc)

Tạo khoá ở [Google AI Studio](https://aistudio.google.com/apikey), đặt vào `GEMINI_API_KEY` trong Script Properties. Không đặt ở Vercel hay `.env`.

AI tắt cho đến khi bạn đồng ý trong **Cài đặt > Quyền riêng tư**. Hộ chiếu và visa có công tắc riêng, mặc định tắt. Ở gói miễn phí, Google có thể dùng nội dung gửi lên để cải thiện sản phẩm: nếu định cho AI đọc giấy tờ, hãy dùng gói trả phí.

Không có Gemini, VIA vẫn đọc ngày, giờ, mã đặt chỗ từ PDF ngay trên máy và vẫn tự nối giấy tờ vào lịch trình.

## 4. Thời tiết

Mặc định dùng Open-Meteo, không cần khoá (miễn phí cho mục đích phi thương mại). Muốn thêm cảnh báo chính thức: đăng ký **One Call API 3.0** của OpenWeather, đặt khoá vào `OPENWEATHER_API_KEY`, rồi đặt `VITE_WEATHER_PROVIDER=openweather` ở Vercel.

## 5. Vercel

1. **Add New > Project**, chọn repo này.
2. **Root Directory**: `via`. Đây là chỗ dễ quên nhất. Các mục còn lại để nguyên.
3. **Environment Variables**: thêm các biến trong `.env.example`.
4. Deploy, rồi chép tên miền (ví dụ `via-xyz.vercel.app`).
5. Firebase **Authentication > Settings > Authorized domains**: thêm tên miền đó.
6. Đặt `APP_URL` trong Script Properties bằng địa chỉ này.

Dùng tên miền đăng nhập riêng (không phải `*.firebaseapp.com`) thì thêm nó vào `frame-src` trong `vercel.json`.

Nên giới hạn khoá web của Firebase: Google Cloud console > **Credentials** > Browser key > *API restrictions*, chỉ giữ Identity Toolkit, Token Service, Firestore, Firebase Installations và FCM Registration. Đừng giới hạn theo website, vì Apps Script cũng dùng khoá này để xác minh đăng nhập.

## 6. Thông báo đẩy (không bắt buộc)

1. Firebase **Project settings > Cloud Messaging > Web Push certificates > Generate key pair**.
2. Đặt khoá công khai vào `VITE_FIREBASE_VAPID_KEY` ở Vercel và deploy lại.
3. Mở app trên điện thoại, **Cài đặt > Nhắc nhở**. iPhone cần iOS 16.4 trở lên và phải thêm app vào Màn hình chính trước.

## 7. Lần dùng đầu

1. Đăng nhập bằng tài khoản Google của bạn.
2. **Cài đặt > Nhà và công việc**: kiểm tra thành phố, múi giờ, sân bay (mặc định Biên Hòa, SGN và LTH) và giờ làm việc.
3. **Google Calendar**: xem lại vai trò từng lịch. VIA đoán theo tên, ví dụ lịch có chữ "Du lịch" là lịch du lịch.
4. **Chuyến đi của tôi**: chuyến có trong lịch sẽ hiện sẵn để tạo.

## Khi có lỗi

| Hiện tượng | Nguyên nhân thường gặp |
|---|---|
| `auth/unauthorized-domain` | chưa thêm tên miền Vercel vào Authorized domains |
| "Missing or insufficient permissions" | chưa deploy rules |
| "The backend did not return JSON" | web app chưa đặt *Anyone*, hoặc URL không phải bản `/exec` |
| "not on the allow list" | đăng nhập khác tài khoản chủ script: thêm vào `ALLOWED_EMAILS` |
| `setup` báo 403 với Firestore | tài khoản chạy script không phải Owner của project Firebase |
| Nhắc nhở không đến | xem **Apps Script > Executions**. Lỗi "requires an index" nghĩa là chưa có index `reminders` |
