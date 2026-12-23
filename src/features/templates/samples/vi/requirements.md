<!-- kmark { page(size:A4) -->

**IT-26-040 v2.0 / Đặt chỗ phòng đọc / 01 — 03**

# Đặc tả yêu cầu

12 tháng 6 2026 · Ví dụ / **Phụ trách** June

**MỤC TIÊU**\
Tránh đặt trùng giữa ba quầy và hiện mọi ghế trống trên một màn hình.

## 01　Vai trò và trách nhiệm

| Vai trò | Trách nhiệm | Duyệt |
| --- | --- | --- |
| Nhân viên | Tìm, đặt và trả ghế | Maya |
| Quản lý | Tổng kết ngày và ngoại lệ | Eli |
| Vận hành | Cài máy và thử khôi phục | June |

## 02　Phạm vi

<!-- kmark { layout:row ratio:1:1 gap:4mm -->
**Bao gồm**\
Dùng trong ngày, 40 ghế, ba quầy, mã đặt chỗ

**Loại trừ**\
Đặt trước, thanh toán và đăng ký thành viên
<!-- kmark } -->

## 03　Giả định

Ghế từ A01 đến D10. Mỗi ghế có ca sáng và chiều. Ba quầy dùng chung sổ.

<!-- --- -->

**IT-26-040 v2.0 / Đặt chỗ phòng đọc / 02 — 03**

# Yêu cầu chức năng

## 04　Quy trình tại quầy

1. Tìm ghế
2. Đặt
3. Cấp mã

## 05　Chức năng

<!-- kmark ratio:2:4:8 -->
| ID | Yêu cầu | Tiêu chí nghiệm thu |
| --- | --- | --- |
| F-01 | Ghế trống | Chỉ liệt kê ghế trống của ca theo thứ tự. |
| F-02 | Đặt chỗ | Hai yêu cầu cùng lúc cho một ghế cùng ca chỉ tạo một lượt đặt. |
| F-03 | Hủy | Hủy theo mã để trả ghế. |
| F-04 | Tổng kết ngày | Báo số ghế đã đặt và còn trống theo ca. |

## 06　Xử lý xung đột

Giữ lượt xác nhận đầu tiên. Hiện “Đã đặt” tại quầy còn lại cùng danh sách mới.

## 07　Dữ liệu

Mã đặt, ngày, ca, ghế, trạng thái và giờ cập nhật. Bỏ tên và liên hệ.

<!-- --- -->

**IT-26-040 v2.0 / Đặt chỗ phòng đọc / 03 — 03**

# Chất lượng và nghiệm thu

## 08　Mục tiêu chất lượng

<!-- kmark ratio:2:4:8 -->
| ID | Yêu cầu | Phương pháp và mục tiêu |
| --- | --- | --- |
| Q-01 | Phản hồi | Ít nhất 95 trên 100 lần tìm từ ba quầy hoàn thành trong 2 giây. |
| Q-02 | Khôi phục | Sau khởi động lại, kiểm tra đủ 10 lượt đặt đã xác nhận. |

## 09　Kiểm thử nghiệm thu

| ID | Phạm vi | Kiểm tra | Phụ trách |
| --- | --- | --- | --- |
| T-01 | F-01 / Q-01 | Ghế trống và thời gian | Maya |
| T-02 | F-02 / Q-02 | Đặt đồng thời và khởi động lại | June |
| T-03 | F-03 / F-04 | Tổng ngày sau hủy | Eli |

**ĐIỀU KIỆN DUYỆT**\
Phát hành khi cả ba phép thử đạt và quản lý quầy đã xem kết quả.

---

**Chủ dịch vụ**　 ＿＿＿＿＿＿　　　 **Vận hành**　 ＿＿＿＿＿＿\
**Ngày duyệt**　 2026 / ＿ ＿ / ＿ ＿

<!-- kmark } -->
