# 🔔 Tới Lượt

Extension hệ Chromium (Chrome, Edge, Brave, Cốc Cốc) viết bằng **TypeScript (Manifest V3)** giúp người học trên `binhdanhocvuso.gov.vn` không phải ngồi canh màn hình khi gặp hàng đợi dài.

## Tính năng chính
- **Hiện vị trí & ETA ngay trên tiêu đề Tab**: Ví dụ `[#39.197 | ~42p] Bình dân học vụ số` và số rút gọn `39k` trên icon tiện ích.
- **Chống ngủ Tab & Máy tính 3 tầng (Keep-Alive)**:
  1. Khóa không cho Chrome Memory Saver xả RAM tab (`autoDiscardable: false`).
  2. Giữ kết nối Port ngầm để chống đóng băng bộ đếm thời gian của trang phòng chờ.
  3. Giữ hệ điều hành không tự Sleep bằng `chrome.power` (tự động nhả ngay khi vào được khóa học hoặc đóng tab).
- **Báo chuông & Thông báo hệ thống 2 chặng**: Báo sớm khi còn `≤ 150` lượt và nổ chuông khi đã vào khóa học (bấm vào thông báo nhảy thẳng tới tab học).
- **An toàn & Minh bạch**: Chỉ đọc văn bản số thứ tự phòng chờ, **không** can thiệp bài học, **không** đụng tới cookie hay VNeID.
