# Quản lý hộ dân Cổ Mỹ

Từ thư mục gốc của dự án, chạy Docker Desktop và các lệnh sau.

```powershell
node setup.mjs
docker compose up -d --build
npm ci
npm run dev -- --host 127.0.0.1
```

Trang thêm và sửa dùng MapLibre cùng các lớp bản đồ của frontend. Chạy `npm run admin:map` ở thư mục gốc để tạo lại tài nguyên trong backend/public/build/map sau khi sửa mã bản đồ. Lệnh này cũng chạy khi cài thư viện npm, khởi động Vite hoặc build frontend. Sau khi tạo tài nguyên, trang quản trị chạy độc lập với Vite. Trình duyệt cần WebGL và kết nối MapTiler để tải nền.

Lần đầu khởi động, chờ Laravel hoàn tất cài thư viện và nhập dữ liệu. Kiểm tra bằng `docker compose logs backend`.

| Dịch vụ | Địa chỉ | Tài khoản |
|---|---|---|
| Bản đồ | http://127.0.0.1:5173 | Công khai |
| Laravel + Bootstrap 4.6.2 | http://127.0.0.1:8000/admin | admin@example.com |
| phpMyAdmin | http://127.0.0.1:8080 | map |

Xem mật khẩu quản trị bằng `docker compose exec backend cat /db/admin-password`. Mật khẩu MySQL là giá trị MAP_PASSWORD trong .env ở thư mục gốc. Giữ riêng file này và backend/.env. MySQL 8.4 dùng database map, máy chủ mysql trong mạng Docker. Dừng bằng `docker compose down`. Không thêm -v nếu cần giữ dữ liệu và mật khẩu.

## Dữ liệu

Lần đầu, DatabaseSeeder đọc src/tan-an.json và public/data/Layer*.geojson. Các thửa trùng số dùng chung danh sách hộ. Các địa điểm standaloneLabel giữ tên gốc. Hộ chưa có số nhà vẫn tìm được theo tên. Bảng parcels lưu các góc theo thứ tự [kinh độ, vĩ độ] cho từng số nhà. Khi sửa, chọn số nhà ở danh sách trên bản đồ và kéo góc hoặc chọn Vẽ lại. Khi thêm số nhà mới, phóng to vị trí cần vẽ, chọn 4 điểm tuần tự quanh nhà rồi lưu. Lùi 1 điểm bỏ góc vừa chọn. Khôi phục trả về hình đã lưu. Hình cũ có hơn 4 góc được giữ nguyên đến khi vẽ lại. Xóa hộ dân vẫn giữ thửa đất. GET /api/households?map=1 trả về danh sách hộ và tọa độ. Bản đồ tự khép kín đa giác.

Sau khi lưu, tải lại bản đồ. Trong chế độ dev, ứng dụng đọc GET /api/households trên 127.0.0.1:8000. API công khai tên, khu vực, đường và số nhà. Khi API không truy cập được, bản đồ dùng dữ liệu tĩnh ban đầu, có thể hiện lại tên cũ. Bản build tĩnh mặc định dùng dữ liệu gốc. Đặt VITE_HOUSEHOLDS_API trong .env trước khi chạy npm run build nếu cần dùng API, ví dụ VITE_HOUSEHOLDS_API=/api/households khi có reverse proxy cùng tên miền.

## Sao lưu MySQL

Đăng nhập /admin và nhấn **Sao lưu SQL**. File co-my-YYYY-MM-DD_HH-mm-ss.sql dùng giờ Việt Nam và chứa toàn bộ bảng của database map, kể cả dữ liệu tài khoản, mã xác thực và tọa độ. Bộ lọc danh sách không ảnh hưởng đến bản sao lưu. File không mã hóa, cần lưu ở nơi riêng tư. File không bao gồm mã nguồn, .env hay các tài nguyên bản đồ tĩnh.

Khi cần kiểm tra khôi phục, chọn một cơ sở dữ liệu trống trên MySQL 8.4 trong phpMyAdmin, vào Import và chọn file SQL. File có lệnh thay thế các bảng cùng tên nên cần kiểm tra kỹ cơ sở dữ liệu đích trước khi nhập.

## Kiểm tra

```powershell
docker compose run --rm --no-deps -e DB_HOST=127.0.0.1 -e DB_PASSWORD=invalid backend php artisan test
docker compose exec backend composer audit
npm run build
```

Các bài kiểm thử dùng SQLite trong bộ nhớ. Ứng dụng chạy MySQL. PHP 8.1 và Laravel 10 được giữ theo yêu cầu. Composer phát hiện cảnh báo trong laravel/framework, nesbot/carbon và laravel/pint. Chỉ dùng cục bộ. Trước khi triển khai công khai cần xử lý cảnh báo và rà soát quyền công bố thông tin hộ dân.
