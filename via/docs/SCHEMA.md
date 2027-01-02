# Schema Firestore

Nguồn chuẩn là [`src/lib/types.ts`](../src/lib/types.ts). Tệp này giải thích cách sắp xếp.

```
users/{uid}                       hồ sơ: ownerId, displayName, email
  settings/app                    cài đặt, đồng ý AI, vai trò từng lịch, mẫu hành lý
  devices/{id}                    token thông báo đẩy của từng thiết bị
  trips/{tripId}                  chuyến đi
    itineraryActivities/{id}      hoạt động, chuyến bay, khách sạn
    destinations/{id}             cẩm nang điểm đến
    preparationTasks/{id}         việc chuẩn bị
    packingItems/{id}             hành lý
    bookings/{id}                 đặt chỗ
    documents/{id}                thông tin giấy tờ (nội dung file nằm trong Drive)
    documentLinks/{docId_targetId} nối giấy tờ với hoạt động, việc, khoản chi
    expenses/{id}                 chi tiêu
    reminders/{id}                nhắc nhở
    weatherCache/{id}             dự báo đã tải, để xem ngoại tuyến
    aiConversations/{id}          tin nhắn với trợ lý
    importHistory/{id}            các lần nhập Sheets
    returnTasks/{id}              việc ngày về
    travelJournal/{id}            nhật ký và ảnh
    emergencyInfo/{id}            thông tin khẩn cấp
```

## Quy ước chung

- Mọi bản ghi có `id`, `ownerId`, `tripId`, `createdAt`, `updatedAt` (mili giây). Trường trống là `null`.
- Ngày là `YYYY-MM-DD`, giờ là `HH:MM` theo đồng hồ tại nơi diễn ra. Múi giờ nằm ở `timeZone` của hoạt động, không có thì lấy của chuyến đi. Nhờ vậy đổi máy hay đổi múi giờ không làm lệch lịch.
- Mỗi lần sửa chỉ ghi các trường thay đổi, nên hai thiết bị sửa hai trường khác nhau đều được giữ. Cùng một trường thì lần ghi sau thắng.
- Bản ghi nhập từ Sheets có `importMeta` (nguồn, khoá dòng, giá trị lần trước). Nhập lại chỉ đổi ô đã đổi trong Sheet và hỏi khi bạn cũng đã sửa ô đó.

## Trường đáng chú ý

| Bản ghi | Trường | Ý nghĩa |
|---|---|---|
| trip | `phaseOverride` | xem thử giai đoạn khác; `null` là theo ngày thật |
| trip | `returnLeadDays` | số ngày cuối chuyển sang chế độ về nhà |
| activity | `calendarEventId`, `calendarHash` | bản sao trên Google Calendar. Có id mà không có hash nghĩa là sự kiện gốc của bạn: VIA không sửa |
| document | `driveFileId` | id file trong Drive. Chỉ backend đọc được, sau khi kiểm tra chủ |
| document | `upload` | `queued` chờ mạng, `stored`, `failed`, `device` (demo) |
| documentLink | `origin` | `auto` máy tự nối, `confirmed` bạn xác nhận, `manual` bạn tự nối |
| expense | `rate`, `rateDate` | tỷ giá lúc nhập, không đổi theo thời gian |
| reminder | `fireAt` + `status` | index nhóm cho trigger gửi nhắc nhở |

## Không có trong Firestore

- Sự kiện Google Calendar: chỉ ở IndexedDB trên máy.
- Nội dung giấy tờ: Drive, và IndexedDB nếu bạn lưu ngoại tuyến. Bản ngoại tuyến của hộ chiếu, visa được mã hoá AES-GCM bằng mật khẩu bạn đặt.
- Khoá bí mật: Script Properties.

## Rules và index

[`firebase/firestore.rules`](../firebase/firestore.rules): chỉ `uid` trùng với đường dẫn và email đã xác minh mới đọc, ghi được; `ownerId`, `tripId`, định dạng ngày và số tiền được kiểm tra khi ghi; tập hợp lạ bị từ chối. Email trong hồ sơ phải là email đang đăng nhập, vì nhắc nhở gửi tới đó.

[`firebase/firestore.indexes.json`](../firebase/firestore.indexes.json): một index nhóm cho `reminders`, và tắt index cho các trường dài.
