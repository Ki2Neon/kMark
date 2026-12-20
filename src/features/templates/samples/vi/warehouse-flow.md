<!-- kmark { page(size:B4 direction:horizontal margin:14mm font_size:12pt) -->

<!-- kmark font_size:11pt color:#00665E font_weight:bold -->
TRUNG TÂM PHÂN PHỐI    /    NHẬP & XUẤT    ·    WH-03

<!-- kmark font_size:25pt color:#0C4D45 width:100% margin:0mm 0mm 4mm -->
# Kiểm tra từ nhập đến xuất kho

<!-- kmark width:100% height:93mm block_align:center mermaid_theme:kmark_clean mermaid_background:paper -->
~~~mermaid
flowchart LR
  A["Nhận"] --> B{"Đếm"}
  B -->|Khớp| C["Xếp kho"]
  C --> D["Lấy hàng"] --> E["Kiểm tra"] --> F["Gửi hàng"]
  B -->|Sai| H["Tạm giữ"]
  H -->|Đếm lại| B
  classDef done fill:#D9F4E7,stroke:#08705C,color:#123D32
  classDef hold fill:#FFF1D7,stroke:#B35B13,color:#733206
  class C,F done
  class H hold
~~~

<!-- kmark width:100% ratio:3:3:8:4 font_size:11pt table(cell_padding:2.7mm layout:fixed fit:auto) -->
| Bàn giao | Nhóm | Nội dung kiểm tra | Ghi nhận |
| --- | --- | --- | --- |
| Nhận hàng | Nhập kho | Đối chiếu mã và số kiện với phiếu giao | Sổ nhập |
| Xếp hàng | Tồn kho | Vị trí, lô và số lượng nhận | Thẻ kho |
| Gửi hàng | Xuất kho | Mã đơn, địa chỉ và số lượng gửi | Sổ xuất |

<!-- kmark page_valign:bottom font_size:12pt color:#984308 width:100% block_background:#FFF0D2 padding:4mm -->
**Sai số lượng**   Chuyển hàng tới khu H–01. Nhờ người khác đếm lại trước khi ghi vào tồn kho khả dụng.

<!-- kmark } -->
