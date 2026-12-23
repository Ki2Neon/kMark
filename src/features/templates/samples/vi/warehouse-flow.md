<!-- kmark { page(size:B4 direction:horizontal) -->

**TRUNG TÂM PHÂN PHỐI / NHẬP & XUẤT · WH-03**

# Kiểm tra từ nhập đến xuất kho

<!-- kmark width:100% height:93mm -->
~~~mermaid
flowchart LR
  A["Nhận"] --> B{"Đếm"}
  B -->|Khớp| C["Xếp kho"]
  C --> D["Lấy hàng"] --> E["Kiểm tra"] --> F["Gửi hàng"]
  B -->|Sai| H["Tạm giữ"]
  H -->|Đếm lại| B
~~~

| Bàn giao | Nhóm | Nội dung kiểm tra | Ghi nhận |
| --- | --- | --- | --- |
| Nhận hàng | Nhập kho | Đối chiếu mã và số kiện với phiếu giao | Sổ nhập |
| Xếp hàng | Tồn kho | Vị trí, lô và số lượng nhận | Thẻ kho |
| Gửi hàng | Xuất kho | Mã đơn, địa chỉ và số lượng gửi | Sổ xuất |

**Sai số lượng** Chuyển hàng tới khu H–01. Nhờ người khác đếm lại trước khi ghi vào tồn kho khả dụng.

<!-- kmark } -->
