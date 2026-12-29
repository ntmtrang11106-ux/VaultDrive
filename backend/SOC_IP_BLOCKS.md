# Khóa IP tự động trong 5 phút

Spring Boot đếm riêng từng IP trong cửa sổ trượt 10 phút. SQLi, XSS và Path Traversal cùng tính vào ngưỡng. Mỗi yêu cầu khớp mẫu bị từ chối với mã 403. Lần thứ 5 kích hoạt khóa 5 phút và ghi hành động `Khóa IP 5 phút` trong `security_logs`.

Trong thời gian khóa, bộ lọc trả 403 cho các yêu cầu API thông thường từ IP này, kể cả đăng nhập. Gửi thêm yêu cầu không kéo dài thời gian khóa. Khi hết hạn, yêu cầu tiếp theo đi qua các bước kiểm tra bình thường và số lần vi phạm được tính lại từ 0. Không có API gỡ chặn thủ công.

HTTP Flood vẫn được giới hạn riêng với mã 429. Các lượt vượt ngưỡng tốc độ không cộng vào 5 lần vi phạm nội dung.

## Fail2ban trên máy chủ Linux

Chỉ bật khi Nginx nhận trực tiếp IP công cộng của khách. Nếu có CDN, proxy khác hoặc NAT dùng chung, cần kiểm tra kiến trúc trước để tránh khóa nhiều người cùng lúc. Không bật trên Docker Desktop để thử bằng IP gateway. Jail bỏ qua IP nội bộ và loopback.

Lần thứ năm Spring Boot đặt header phản hồi nội bộ `X-VaultDrive-Lock: 1`. Với phản hồi 403 kèm header này, Nginx ghi giờ và IP kết nối vào `nginx_logs/vaultdrive-lock.log`, rồi ẩn header với trình duyệt. Fail2ban nhận một quyết định khóa đã đủ ngưỡng nên dùng `maxretry = 1`. Các 403 do phân quyền, 429 và yêu cầu bị từ chối trong thời gian khóa không tạo quyết định mới.

Từ thư mục dự án trên VPS, sau khi kiểm tra cấu hình và IP nguồn, dùng cả hai tệp Compose trong những lần triển khai có Fail2ban. Tạo lại Nginx để nạp cấu hình mới. Khi tạo lại Nginx cần tạo lại Fail2ban để dùng chung không gian mạng.

```bash
docker compose -f docker-compose.yml -f docker-compose.fail2ban.yml config --quiet
docker compose -f docker-compose.yml -f docker-compose.fail2ban.yml up -d --build --no-deps backend
docker compose -f docker-compose.yml -f docker-compose.fail2ban.yml up -d --no-deps --force-recreate nginx fail2ban
docker compose -f docker-compose.yml -f docker-compose.fail2ban.yml exec -T fail2ban fail2ban-client status vaultdrive
```

Fail2ban áp dụng iptables INPUT trên TCP 80 trong không gian mạng của Nginx. Lệnh chặn không áp dụng cho SSH của máy chủ. Sau độ trễ đọc log, trình duyệt có thể báo lỗi kết nối thay vì nhận HTTP 403. Thời gian chặn 300 giây tính từ khi Fail2ban áp dụng luật. Thẻ blacklist trên SOC vẫn đếm khóa của Spring Boot nên có thể lệch vài giây. Khi chỉ chạy Compose mặc định, Spring Boot vẫn khóa IP ở tầng ứng dụng.

## Khởi động lại

Bộ đếm chưa đạt ngưỡng nằm trong RAM. Khi khởi động lại, backend đọc nhật ký đã lưu và chỉ khôi phục thời gian còn lại của các khóa 5 phút. Ví dụ, khóa lúc 10:04 và khởi động lại lúc 10:07 thì IP được mở lúc 10:09. Bảng `blocked_ips` của phiên bản quản trị cũ không còn được truy vấn. Bản sửa không xóa dữ liệu cũ.

## Nhật ký mẫu trên Docker Compose

Mặc định chế độ mẫu tắt. Để bật riêng trên máy demo, đặt `SOC_DEMO_INIT_MODE=always` trong tệp `.env` cạnh `docker-compose.yml`, sau đó chạy `docker compose up -d --no-deps backend` với image V5 đã build. Spring Boot thực thi `init.sql` sau khi Hibernate tạo bảng. Nếu bảng trống, hệ thống thêm 8 sự kiện giả lập với IP 192.0.2.11–14 và ngày giờ cố định. Chúng chỉ minh họa dashboard và không kích hoạt khóa IP.

Grafana gộp mọi sự kiện theo cặp IP và loại, cộng tổng số lần phát hiện và hiển thị thời gian, hành động, mức độ của lần gần nhất. Số lần là tổng tích lũy trong dữ liệu backend đã nạp, độc lập với khoảng thời gian của biểu đồ và ngưỡng khóa 10 phút. Năm cảnh báo HTTP Flood thuộc năm cửa sổ vượt ngưỡng sẽ hiện ở một dòng, với mốc cuối 20:46:48 ngày 27/12/2026. Số cảnh báo khác với số yêu cầu HTTP.

Để tắt, đổi giá trị thành `never` rồi chạy lại lệnh trên. Các bản ghi đã có được giữ nguyên. Nếu để chế độ mẫu bật, bảng trống sẽ được nạp lại khi backend khởi động.

## Kiểm tra trên máy phát triển

Trong thư mục backend, chạy `.\mvnw.cmd "-Dtest=IpBlockPolicyTest" test` bằng PowerShell. Các kiểm thử dùng mốc thời gian giả lập để kiểm tra giây 299 và 300, không cần chờ 5 phút hay gây khóa IP máy thật.

Cấu hình hiện tại dùng một backend. Nhiều người cùng IP có thể cùng chịu ảnh hưởng. Nginx giới hạn tốc độ độc lập với quy tắc khóa IP của Spring.
