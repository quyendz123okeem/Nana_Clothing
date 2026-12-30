# Vận hành cửa hàng NA&NA

## Mở dự án đã có dữ liệu

Giữ nguyên .env và .pgdata. Chạy node pg.mjs ở terminal riêng nếu chưa có PostgreSQL. Sau khi cập nhật mã, chạy npm ci, npx prisma generate, npm run db và npm run build. Khởi động npm run start:api rồi npm run start:web trong hai terminal. Không chạy lại seed trên database đang dùng. Nếu đã đăng nhập ở bản cũ, hãy đăng xuất và đăng nhập lại để cấp cookie mới.

## Mua sắm

- Nút kính lúp mở tìm theo từ khóa hoặc tệp ảnh. Ảnh PNG, JPEG hoặc WebP tối đa 6 MB được thu nhỏ thành 48 × 48 pixel trên thiết bị để so sánh phân bố màu và độ tương phản theo từng vùng. Trình duyệt tải ảnh đại diện từ catalog. Ảnh từ máy chủ chặn CORS có thể bị bỏ qua. Các mẫu dùng cùng ảnh được gộp trong kết quả. Đây là phép so khớp hình ảnh, chưa có mô hình CLIP.
- Bấm tên sản phẩm để mở đường dẫn /san-pham/{id} có dữ liệu Product, metadata và Open Graph. Bấm ảnh để xem nhanh. Sitemap lấy danh sách sản phẩm chưa ẩn từ API.
- Khách vãng lai chọn Tra cứu đơn hàng ở chân trang. Cần nhập mã đơn, email và điện thoại trùng đơn. Khách đăng nhập vào Tài khoản để xem đơn, vận đơn, thông báo và lịch sử giao dịch.
- Khi gửi lại yêu cầu đặt hàng, dùng cùng requestKey UUID và cùng nội dung. Nếu dùng lại khóa cho đơn khác, API từ chối. Website giữ khóa trong sessionStorage tới khi nhận kết quả. expectedTotal là tổng đã hiển thị. Server kiểm tra lại giá, coupon và tồn kho. Client API tự viết cần gửi hai trường này để có cùng bảo vệ.

## Quản trị

- Super Admin mở Tổng quan → Quyền chỉnh sửa theo vai trò để cấu hình các module được phép ghi cho Admin và Staff. Quyền quản lý vai trò tài khoản dành cho Super Admin. Quyền xem quản trị vẫn theo nhóm nhân viên. Thanh toán và hoàn tiền chỉ dành cho Admin hoặc Super Admin. Không cấp tài khoản nhân viên cho người chưa được phép xem thông tin đơn.
- Trong Cấu hình, thêm bản ghi giới thiệu, liên hệ, chính sách đổi trả và quyền riêng tư. Hai trường phí giao hàng và ngưỡng miễn phí dùng số nguyên VNĐ. Chọn sửa bản ghi hiện có để tránh trùng khóa.
- Form sản phẩm, ảnh, biến thể và phân quyền cho phép chọn tên thay cho nhập ID. Excel xuất danh sách sản phẩm, gồm ID quan hệ nhưng không chứa các hàng ảnh hoặc SKU. Dùng file xuất làm mẫu. Khi tạo mới để trống id. Khi cập nhật giữ nguyên id. Không dùng công thức. Kiểm tra tệp trước khi nhập, chỉ dùng tệp tin cậy. Tối đa 500 dòng mỗi lần. Xuất CSV chỉ gồm trang đang xem.
- Chọn Phân tích 30 ngày để xem tổng tiền của các đơn tạo trong 30 ngày vẫn có trạng thái PAID và tối đa 40 SKU tồn dưới 5. Có khóa OpenAI thì gửi số liệu tổng hợp và SKU để nhận nhận xét. Không có khóa thì chỉ trả số liệu.
- Khi chuyển CONFIRMED sang SHIPPED cần nhập hãng vận chuyển và mã vận đơn. Khi đã giao COD và thu đủ tiền mới chọn xác nhận giao xong. Khách thấy trạng thái trong tài khoản. Chưa kết nối API của đơn vị vận chuyển, nhân viên cập nhật trực tiếp.

## Hoàn hàng và thanh toán

1. Khách đã nhận đơn gửi yêu cầu trả cả đơn. Nhân viên duyệt hoặc từ chối. Khi nhận hàng thực tế chọn Nhận hàng trả rồi xác nhận có nhập lại kho hay không. Trạng thái RECEIVED chỉ có thể ghi một lần.
2. Với COD và payOS, thực hiện hoàn ngoài hệ thống trước. Quản trị viên nhập chứng từ thật và xác nhận đúng số tiền. Thao tác này chỉ ghi nhận chứng từ. Nó không chuyển tiền và không tự xác minh được giao dịch bên ngoài.
3. Với VNPay và MoMo, adapter chỉ gọi sandbox để yêu cầu hoàn toàn bộ. Kiểm tra lại số tiền và mã đơn trước khi xác nhận. Trạng thái REFUND_PENDING nghĩa là chưa có kết quả chắc chắn. Chọn Đối soát trong Thanh toán để truy vấn nhà cung cấp, tránh gửi lại lệnh hoàn. Nếu cổng chưa xác nhận, giữ nguyên trạng thái để kiểm tra với merchant. Không có hoàn từng phần.
4. Đơn online giữ kho 15 phút theo đồng hồ server. Tác vụ kiểm tra mỗi phút và khi khởi động. Đơn COD không tự hết hạn. Callback hoặc đối soát ghi nhận thanh toán sau khi đã hoàn kho sẽ đưa đơn vào REVIEW. Kiểm tra rồi xử lý hoàn, không xuất hàng tự động.
5. Đối soát do Admin khởi chạy. Hệ thống chưa đồng bộ định kỳ sao kê ngân hàng. Cần thử với tài khoản sandbox và webhook HTTPS thực tế trước khi mở bất kỳ cổng nào. payOS cần endpoint test tương thích. Không đổi URL sang cổng thật khi đang thử.

Tài liệu giao thức tham khảo gồm [MoMo Refund](https://developers.momo.vn/v3/docs/payment/api/payment-api/refund/), [VNPay querydr và refund](https://sandbox.vnpayment.vn/apis/docs/truy-van-hoan-tien/querydr%26refund.html) và [payOS](https://payos.vn/docs/api/).

## Phiên và triển khai

Refresh token đặt trong cookie HttpOnly SameSite Strict, phạm vi /api/auth, cờ Secure theo PUBLIC_URL HTTPS. Refresh và logout yêu cầu x-store bằng 1. Access token thời hạn 15 phút lưu trong localStorage. Dùng HTTPS, cấu hình PUBLIC_URL, API_ORIGIN và proxy cùng origin. Giới hạn lượt gọi đang áp dụng từng tiến trình. HTTP_LOG=1 bật log phương thức, đường dẫn mẫu, mã HTTP và thời gian. Log không bao gồm payload hay tham số truy vấn. Rà soát CSP, XSS, quản lý khóa và giới hạn theo IP thật sau proxy trước khi mở công khai.

PostgreSQL cần sao lưu bằng công cụ của nhà cung cấp hoặc pg_dump tương thích với phiên bản server. Ví dụ khi đã cấu hình kết nối qua biến PGHOST, PGUSER, PGDATABASE và thông tin đăng nhập ngoài lệnh, chạy pg_dump -Fc -f nana.dump. Giữ bản sao mã hóa ở nơi hạn chế quyền truy cập. Dùng pg_restore --exit-on-error --no-owner -d nana_restore nana.dump để kiểm tra vào database trống tách biệt. Không commit bản sao. Máy phát triển chưa có pg_dump, chưa chạy diễn tập khôi phục.

## Phạm vi đã kiểm tra

Bộ kiểm thử cục bộ dùng dữ liệu phát triển riêng, không có giao dịch tiền thật. Chưa thử Google, SMTP, Cloudinary, OpenAI, webhook hoặc hoàn tiền trên tài khoản của nhà cung cấp. Chưa triển khai Docker, Railway hay Vercel. Vẫn sử dụng Radix trực tiếp cho hộp thoại. Swagger có route, tham số lọc và schema đầu vào chính, chưa mô tả chi tiết mọi phản hồi. Phân trang truy vấn thường và sale chạy ở database. Tìm kiếm ngữ nghĩa, sắp xếp nâng cao và gợi ý còn tính điểm trong bộ nhớ. Cần kiểm thử tải và bổ sung chỉ mục vector cho catalog lớn.

