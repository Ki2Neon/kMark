<!-- kmark { page(size:A3 direction:horizontal) -->

**IT-26-041 / Đặt chỗ phòng đọc · v2.0 12 tháng 6 2026 · Ví dụ**

# Kiến trúc hệ thống

1. Máy tại quầy
2. Dịch vụ
3. Dữ liệu và báo cáo

<!-- kmark width:100% height:112mm -->
```mermaid
flowchart LR
  A["Quầy A"]
  B["Quầy B"]
  C["Quầy C"]
  D["Đặt chỗ"]
  E["Tìm ghế"]
  F["Sổ đặt chỗ"]
  G["Chỉ mục"]
  H["Báo cáo ngày"]
  A & B & C --> D
  D -->|01| F
  D -->|02| E
  F -->|03| G
  G --> E
  F -->|04| H
```

| ID | Luồng | Thao tác | Kiểm tra nhất quán |
| --- | --- | --- | --- |
| 01 | Đặt chỗ → Sổ đặt chỗ | Đặt hoặc hủy | Kiểm tra trùng ghế theo khung giờ |
| 02 | Đặt chỗ → Tìm ghế | Liệt kê ghế trống hôm nay | Kiểm tra sổ trước khi ghi |
| 03 | Sổ đặt chỗ → Chỉ mục | Cập nhật chỉ mục | Kiểm đủ 40 ghế trước khi công bố |
| 04 | Sổ đặt chỗ → Báo cáo ngày | Chạy sau khi đóng cửa | Kiểm tra 40 ghế mỗi khung giờ |

Thiết kế June / Liên quan IT-26-040 · F-01–04

<!-- kmark } -->
