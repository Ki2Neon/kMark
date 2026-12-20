<!-- kmark { page(size:A4 direction:vertical margin:17mm font_size:11pt) -->
<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10pt padding:3mm -->
**IT-26-040　　 v2.0　　 /　　 Đặt chỗ phòng đọc　　 /　　 01  —  03**

<!-- kmark color:#233f6c font_size:22pt -->
# Đặc tả yêu cầu

<!-- kmark color:#5e448c font_size:10pt -->
12 tháng 6 2026　 ·　 Ví dụ　　 /　　 **Phụ trách**　 June

<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:13pt padding:5mm -->
**MỤC TIÊU**\
Tránh đặt trùng giữa ba quầy và hiện mọi ghế trống trên một màn hình.

<!-- kmark color:#5e448c font_size:14pt -->
## 01　Vai trò và trách nhiệm

<!-- kmark width:100% ratio:3:6:4 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| Vai trò | Trách nhiệm | Duyệt |
| --- | --- | --- |
| Nhân viên | Tìm, đặt và trả ghế | Maya |
| Quản lý | Tổng kết ngày và ngoại lệ | Eli |
| Vận hành | Cài máy và thử khôi phục | June |

<!-- kmark color:#5e448c font_size:14pt -->
## 02　Phạm vi

<!-- kmark { layout:row ratio:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:11pt padding:4mm -->
**Bao gồm**\
Dùng trong ngày, 40 ghế, ba quầy, mã đặt chỗ

<!-- kmark width:100% block_background:#f1edfa color:#5e448c font_size:11pt padding:4mm -->
**Loại trừ**\
Đặt trước, thanh toán và đăng ký thành viên
<!-- kmark } -->

<!-- kmark color:#5e448c font_size:14pt -->
## 03　Giả định

Ghế từ A01 đến D10. Mỗi ghế có ca sáng và chiều. Ba quầy dùng chung sổ.

<!-- --- -->

<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10pt padding:3mm -->
**IT-26-040　　 v2.0　　 /　　 Đặt chỗ phòng đọc　　 /　　 02  —  03**

<!-- kmark color:#233f6c font_size:22pt -->
# Yêu cầu chức năng

<!-- kmark color:#5e448c font_size:14pt -->
## 04　Quy trình tại quầy

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:10.5pt padding:3mm -->
**01　Tìm ghế**

<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10.5pt padding:3mm -->
**02　Đặt**

<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:10.5pt padding:3mm -->
**03　Cấp mã**
<!-- kmark } -->

<!-- kmark color:#5e448c font_size:14pt -->
## 05　Chức năng

<!-- kmark width:100% ratio:2:4:8 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| ID | Yêu cầu | Tiêu chí nghiệm thu |
| --- | --- | --- |
| F-01 | Ghế trống | Chỉ liệt kê ghế trống của ca theo thứ tự. |
| F-02 | Đặt chỗ | Hai yêu cầu cùng lúc cho một ghế cùng ca chỉ tạo một lượt đặt. |
| F-03 | Hủy | Hủy theo mã để trả ghế. |
| F-04 | Tổng kết ngày | Báo số ghế đã đặt và còn trống theo ca. |

<!-- kmark color:#5e448c font_size:14pt -->
## 06　Xử lý xung đột

<!-- kmark width:100% block_background:#f1edfa color:#5e448c font_size:11pt padding:4mm -->
Giữ lượt xác nhận đầu tiên. Hiện “Đã đặt” tại quầy còn lại cùng danh sách mới.

<!-- kmark color:#5e448c font_size:14pt -->
## 07　Dữ liệu

Mã đặt, ngày, ca, ghế, trạng thái và giờ cập nhật. Bỏ tên và liên hệ.

<!-- --- -->

<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10pt padding:3mm -->
**IT-26-040　　 v2.0　　 /　　 Đặt chỗ phòng đọc　　 /　　 03  —  03**

<!-- kmark color:#233f6c font_size:22pt -->
# Chất lượng và nghiệm thu

<!-- kmark color:#5e448c font_size:14pt -->
## 08　Mục tiêu chất lượng

<!-- kmark width:100% ratio:2:4:8 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| ID | Yêu cầu | Phương pháp và mục tiêu |
| --- | --- | --- |
| Q-01 | Phản hồi | Ít nhất 95 trên 100 lần tìm từ ba quầy hoàn thành trong 2 giây. |
| Q-02 | Khôi phục | Sau khởi động lại, kiểm tra đủ 10 lượt đặt đã xác nhận. |

<!-- kmark color:#5e448c font_size:14pt -->
## 09　Kiểm thử nghiệm thu

<!-- kmark width:100% ratio:2:4:6:2 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| ID | Phạm vi | Kiểm tra | Phụ trách |
| --- | --- | --- | --- |
| T-01 | F-01 / Q-01 | Ghế trống và thời gian | Maya |
| T-02 | F-02 / Q-02 | Đặt đồng thời và khởi động lại | June |
| T-03 | F-03 / F-04 | Tổng ngày sau hủy | Eli |

<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:12pt padding:4mm -->
**ĐIỀU KIỆN DUYỆT**\
Phát hành khi cả ba phép thử đạt và quản lý quầy đã xem kết quả.

---

**Chủ dịch vụ**　 ＿＿＿＿＿＿　　　 **Vận hành**　 ＿＿＿＿＿＿\
**Ngày duyệt**　 2026 / ＿ ＿ / ＿ ＿
<!-- kmark } -->
