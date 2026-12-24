# Bản đồ thông minh

Từ thư mục gốc của dự án, chạy Docker Desktop và các lệnh sau.

```powershell
node setup.mjs
docker compose up -d --build
npm ci
npm run build
```

Trang thêm và sửa dùng MapLibre cùng các lớp bản đồ của frontend. Chạy `npm run admin:map` ở thư mục gốc để tạo lại tài nguyên trong backend/public/build/map sau khi sửa mã bản đồ. Lệnh này cũng chạy khi cài thư viện npm, khởi động Vite hoặc build frontend. Sau khi tạo tài nguyên, trang quản trị chạy độc lập với Vite. Trình duyệt cần WebGL và kết nối MapTiler để tải nền.

Lần đầu khởi động, chờ Laravel hoàn tất cài thư viện và nhập dữ liệu. Kiểm tra bằng `docker compose logs backend`.

| Dịch vụ | Địa chỉ | Tài khoản |
|---|---|---|
| Bản đồ | http://127.0.0.1:8000/comy-cuatung/ | Công khai |
| Laravel + Bootstrap 4.6.2 | http://127.0.0.1:8000/quan-tri | admin@example.com |
| phpMyAdmin | http://127.0.0.1:8080 | map |

Xem mật khẩu quản trị bằng `docker compose exec backend cat /db/admin-password`. Mật khẩu MySQL là giá trị MAP_PASSWORD trong .env ở thư mục gốc. Giữ riêng file này và backend/.env. MySQL 8.4 dùng database map, máy chủ mysql trong mạng Docker. Dừng bằng `docker compose down`. Không thêm -v nếu cần giữ dữ liệu và mật khẩu.

## Dữ liệu và triển khai

Dùng chung MySQL. Bảng `maps` liên kết một tài khoản Laravel qua `user_id` duy nhất. Bảng `households` lưu trực tiếp `number`, `landmark`, `points` và `properties`. Mỗi số nhà có một dòng, các số phụ có `parent_id` trỏ về dòng chính. Hộ chưa định vị có `number` là NULL. Cột `parcel_id` giữ ID thửa cũ. Các địa điểm và thửa chưa gán hộ có `standalone=1`. Mỗi số nhà chỉ được dùng một lần trên cùng bản đồ. Nếu hộ gắn với địa điểm, tên địa điểm và ranh giới nằm trên cùng bản ghi với hộ. Bảng `map_features` lưu các lớp khác. Cả hai bảng có khóa ngoại `map_id`. Mỗi cặp bản đồ và số nhà xác định một thửa đất. Trang quản trị chỉ dùng bản đồ của tài khoản đăng nhập.

Chạy `php artisan migrate --seed --force` trong backend khi triển khai thủ công. Docker tự chạy các bước này. Migration gán dữ liệu cũ cho Cổ Mỹ. Seeder nhập dữ liệu từ `database/seeders/comy-cuatung` một lần, giữ tọa độ đã sửa và danh sách hộ hiện có. Nếu chạy ngoài Docker, mật khẩu khởi tạo nằm trong `storage/app/admin-password`.

Trỏ web server tới `backend/public`, ưu tiên `index.html` cho thư mục bản đồ và chuyển các đường dẫn động về `index.php`. Đặt `APP_URL` và `MAP_ORIGIN` thành `https://bandothongminh.com` trong `backend/.env`. Mã QR dùng MAP_ORIGIN và slug. Build mặc định ghi vào `backend/public/comy-cuatung/`. Chạy `npm run dev` để dùng Vite và proxy API đến Laravel cục bộ.

API công khai `GET /api?slug=comy-cuatung` trả thông tin bản đồ, tên hộ, khu vực, đường, số nhà, ranh giới và các lớp địa điểm. Thiếu slug trả 422, slug không tồn tại trả 404. Sau khi sửa dữ liệu chỉ cần tải lại trang. Không dùng thư mục dist cũ để triển khai.

## Thêm thôn

Ví dụ trong terminal zsh tại thư mục gốc, thay slug và email bằng giá trị thật. Lệnh hỏi thông tin thôn, tâm bản đồ và mật khẩu. Đăng nhập tại `/quan-tri` để thêm hộ và vẽ thửa đất.

```sh
docker compose exec backend php artisan map:create thon-moi admin@example.org
VITE_MAP_SLUG=thon-moi npm run build
```

## Sao lưu MySQL

Nút **Sao lưu SQL** xuất các dòng của thôn trong hai bảng `households` và `map_features` dưới dạng INSERT. File chứa dữ liệu cá nhân, cần lưu riêng tư. Khi khôi phục cần có sẵn cấu trúc bảng, bản đồ cùng ID và kiểm tra trùng khóa. Tài khoản và cấu hình bản đồ cần sao lưu riêng ở cấp máy chủ.

## Kiểm tra

```powershell
docker compose run --rm --no-deps -e DB_HOST=127.0.0.1 -e DB_PASSWORD=invalid backend php artisan test
docker compose exec backend composer audit
npm run build
```

Các bài kiểm thử dùng SQLite trong bộ nhớ. Ứng dụng chạy MySQL. PHP 8.1 và Laravel 10 được giữ theo yêu cầu. Composer phát hiện cảnh báo trong laravel/framework, nesbot/carbon và laravel/pint. Chỉ dùng cục bộ. Trước khi triển khai công khai cần xử lý cảnh báo và rà soát quyền công bố thông tin hộ dân.

Khi nâng cấp từ bản có bảng `parcels`, sao lưu toàn bộ MySQL, dừng ghi dữ liệu và chạy `php artisan migrate --force`. Migration kiểm tra ranh giới trước khi bỏ bảng cũ. File SQL cũ cần được nhập trên cấu trúc cũ trước khi chạy migration.
