<!-- kmark { page(size:A3 direction:horizontal margin:15mm font_size:13pt) -->
<!-- kmark color:#233f6c font_size:12pt -->
**IT-26-041　　 /　　 Đặt chỗ phòng đọc　　 ·　　 v2.0　　　 12 tháng 6 2026　 ·　 Ví dụ**

<!-- kmark color:#233f6c font_size:27pt -->
# Kiến trúc hệ thống

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#315991 color:#ffffff font_size:12pt padding:3mm -->
**01　Máy tại quầy**

<!-- kmark width:100% block_background:#13605c color:#ffffff font_size:12pt padding:3mm -->
**02　Dịch vụ**

<!-- kmark width:100% block_background:#975318 color:#ffffff font_size:12pt padding:3mm -->
**03　Dữ liệu và báo cáo**
<!-- kmark } -->

<!-- kmark mermaid_theme:kmark_clean mermaid_font_size:18 width:300mm height:112mm block_align:center -->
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
  classDef desk fill:#eaf1fc,stroke:#315991,color:#17325b
  classDef app fill:#13605c,stroke:#13605c,color:#ffffff
  classDef data fill:#fff1c9,stroke:#ac6723,color:#623c17
  class A,B,C desk
  class D,E app
  class F,G,H data
```

<!-- kmark width:100% ratio:1:4:5:7 table(layout:fixed fit:shrink cell_padding:2mm) font_size:11.5pt -->
| ID | Luồng | Thao tác | Kiểm tra nhất quán |
| --- | --- | --- | --- |
| 01 | Đặt chỗ → Sổ đặt chỗ | Đặt hoặc hủy | Kiểm tra trùng ghế theo khung giờ |
| 02 | Đặt chỗ → Tìm ghế | Liệt kê ghế trống hôm nay | Kiểm tra sổ trước khi ghi |
| 03 | Sổ đặt chỗ → Chỉ mục | Cập nhật chỉ mục | Kiểm đủ 40 ghế trước khi công bố |
| 04 | Sổ đặt chỗ → Báo cáo ngày | Chạy sau khi đóng cửa | Kiểm tra 40 ghế mỗi khung giờ |

<!-- kmark color:#233f6c font_size:11pt -->
Thiết kế   June　　 /　　 Liên quan    IT-26-040　 ·　 F-01–04
<!-- kmark } -->
