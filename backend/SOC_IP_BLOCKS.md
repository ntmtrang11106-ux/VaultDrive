# Quản lý IP bị chặn

Spring Boot lưu các lệnh chặn đang hiệu lực trong bảng `blocked_ips`. Cấu hình Hibernate `ddl-auto=update` tạo bảng và thêm cột `admin_email` vào `security_logs`. Giữ nguyên dữ liệu hai bảng khi triển khai lại.

Trong 10 phút gần nhất, lần thứ năm cùng IP khớp SQLi, XSS hoặc Path Traversal sẽ tạo một lệnh chặn. HTTP Flood chỉ giới hạn tốc độ. Lệnh chặn không hết hạn. Khi gỡ, hệ thống ghi sự kiện `IP_UNBLOCKED` kèm email admin và đếm lại từ đầu. Nhật ký trước lần gỡ vẫn được giữ. Các log lịch sử đơn thuần không tạo lại lệnh chặn khi khởi động.

## API dành cho ROLE_ADMIN

Gửi `Authorization: Bearer <JWT>`. Backend kiểm tra quyền trong JWT và tài khoản hiện tại. Nếu admin đang dùng chung IP bị chặn, phiên admin còn hiệu lực vẫn có thể gọi hai API quản lý. Nếu cần đăng nhập lại, dùng một IP khác chưa bị chặn.

### GET /api/admin/blocked-ips

Trả về HTTP 200 với danh sách mới nhất trước hoặc `[]` nếu không có IP đang bị chặn. Ví dụ dữ liệu minh họa theo giờ cục bộ của backend.

```json
[{"id":17,"ip":"192.0.2.51","blockedAt":"2026-12-28T10:04:00","triggerType":"XSS"}]
```

`triggerType` là loại vi phạm cuối cùng làm IP đạt ngưỡng. Năm vi phạm có thể thuộc ba loại khác nhau.

### DELETE /api/admin/blocked-ips/17

Dùng `id` của lần chặn được chọn. Thành công trả 204 và không có body. Nếu lệnh chặn đã được gỡ, trả 404. Cả hai trường hợp nên tải lại danh sách. IP bị chặn lại sẽ có mã mới.

## Phạm vi

Áp dụng cho một instance Spring Boot như cấu hình Compose của dự án. Nginx vẫn giới hạn lưu lượng độc lập. Backend chỉ tin X-Real-IP từ proxy đã cấu hình và chỉ công bố cổng 8080 trên localhost. Địa chỉ IP có thể dùng chung giữa nhiều người.
