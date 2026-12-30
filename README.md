# NA&NA Clothing

## Thử trợ lý tư vấn

Mở trang chủ, chọn Trợ lý AI và thử “Gợi ý đồ đi làm”, sau đó chọn “Xem mẫu rẻ hơn”. Trợ lý lấy giá mẫu đầu tiên làm mốc và giữ các điều kiện trong phiên. Chọn “Bắt đầu tư vấn mới” để bỏ điều kiện cũ. Thử “ngực 86” rồi “eo 68” để đối chiếu bảng cỡ. Bắt đầu phiên mới không xóa lịch sử đã lưu.

Trong chế độ cục bộ, `api/stylist.ts` đọc từ khóa, màu, cỡ, dịp mặc và giá. `api/catalog.ts` lọc biến thể còn hàng và xếp hạng tối đa ba thẻ cho mỗi lượt. Từ điển có giới hạn, đặc biệt với kiểu trang phục mới và câu hỏi nhiều điều kiện.

Để bật lời tư vấn từ mô hình, đặt `OPENAI_API_KEY` trong tệp `.env` ở thư mục gốc và khởi động lại API. Không đưa khóa vào mã giao diện hoặc Git. Khi có sản phẩm, máy chủ có thể gửi tin nhắn hiện tại, tối đa bốn tin gần nhất và mô tả sản phẩm cho OpenAI. Dịch vụ có thể phát sinh phí. Nhãn dưới câu trả lời cho biết nguồn lời tư vấn. Câu hỏi về cỡ được xử lý bằng bảng cỡ. Nếu dịch vụ lỗi, thẻ sản phẩm vẫn hoạt động. Lập chỉ mục vectơ là bước tùy chọn.

Sau khi chuẩn bị cơ sở dữ liệu thử theo hướng dẫn bên dưới, chạy `npm run test:stylist`. Bộ thử dùng dữ liệu mẫu trong `nana_test` và mô phỏng phản hồi OpenAI, không dùng khóa thật.

Ứng dụng bán hàng tiếng Việt. Tên tạm URBAN STYLE được thay bằng NA&NA theo hai ảnh đính kèm. Logo và banner gốc nằm trong web/public. Banner đầu trang dùng ảnh người dùng cung cấp. 16 ảnh minh họa danh mục được tạo bằng AI. Ba dòng sản phẩm mẫu dùng lại các ảnh này, chưa thể hiện từng màu thực tế. Xác nhận quyền sử dụng thương hiệu, ảnh, thông tin liên hệ, bảng cỡ và chính sách trước khi phát hành.

## Kiến trúc

- **web/app** dùng Next.js App Router, TypeScript, Tailwind, Radix Dialog, Lucide, Framer Motion và Recharts. Next chuyển /api tới API_ORIGIN. Giao diện gọi API cùng origin.
- **api** chia các controller NestJS theo tài khoản, catalog, đơn hàng, thanh toán và quản trị. Zod kiểm tra dữ liệu đầu vào. Guard giới hạn tần suất. Quyền đọc từ PostgreSQL.
- **prisma** có [schema](prisma/schema.prisma), [migration](prisma/migrations/001_init/migration.sql), seed và bootstrap. [ERD Mermaid](docs/erd.md) thể hiện khóa và quan hệ. Các bảng vật lý dùng tên model Prisma theo PascalCase.
- **tests** chứa unit, integration Node và luồng Chrome. [Ảnh desktop](docs/desktop.png) và [ảnh mobile](docs/mobile.png).
- Đặt hàng dùng giá từ DB, trừ kho có điều kiện trong transaction theo thứ tự ID, lưu giá chốt, ghi nhật ký kho. Hủy COD đang chờ sẽ hoàn kho. COD chỉ được đánh dấu đã thu khi nhân viên xác nhận giao xong. URL quay về trình duyệt không xác nhận thanh toán.

## Chạy cục bộ

Cần Node 24, npm và PostgreSQL UTF-8. Trên Windows PowerShell có thể dùng npm.cmd và npx.cmd. Chạy từ thư mục gốc.

```powershell
npm.cmd ci
npx.cmd prisma generate
node local.cjs
```

local.cjs chỉ khởi tạo .env khi chưa tồn tại. File .env hiện tại chứa thông tin cục bộ đã sinh ngẫu nhiên. Không ghi đè, gửi hoặc commit file này. Với database có sẵn, sửa DATABASE_URL và bỏ qua pg.mjs. Khi dùng PostgreSQL nhúng, mở terminal riêng và giữ chạy.

```powershell
node pg.mjs
```

Lần đầu với database phát triển trống, chạy các lệnh sau. Bỏ qua seed nếu đã có sản phẩm.

```powershell
npm.cmd run db
npm.cmd run seed
npm.cmd run build
```

Dùng hai terminal khác nhau.

```powershell
npm.cmd run start:api
```

```powershell
npm.cmd run start:web
```

Khi phát triển có thể dùng npm run api và npm run web. Không chạy dev cùng lúc với bản build trong cùng thư mục web/.next. Dừng từng tiến trình bằng Ctrl+C, dừng database sau cùng.

- [Cửa hàng](http://127.0.0.1:3000) • [Quản trị](http://127.0.0.1:3000/admin) • [Swagger](http://127.0.0.1:4000/api/docs) • [OpenAPI JSON](http://127.0.0.1:4000/api/docs-json)
- Đăng nhập từ biểu tượng tài khoản trước khi vào /admin. Email admin@nana.test hoặc customer@nana.test. Mật khẩu của cả hai là giá trị SEED_PASSWORD trong .env tại thời điểm seed.
- Mã NANA10 giảm 10%. Dữ liệu phát triển có 48 sản phẩm, 12 đơn đã giao kèm đánh giá, 3 bộ sưu tập. Các lần chạy test tiếp tục tạo bản ghi phát triển.
- Tạo sản phẩm theo thứ tự danh mục, thương hiệu, sản phẩm, hình ảnh, biến thể có tồn kho. Chọn các quan hệ theo tên trong biểu mẫu. Sản phẩm chưa có biến thể còn hàng sẽ không hiện ngoài cửa hàng. Xuất CSV theo trang. Nhập CSV dùng tiêu đề giống file xuất, để trống id khi thêm. Xuất Excel cho toàn bộ sản phẩm. Nhập CSV hoặc Excel tối đa 500 dòng mỗi lô trong một transaction. Dùng đúng thứ tự cột Excel đã xuất. Ảnh và biến thể quản lý riêng.

## Đăng nhập quản trị và xác minh điện thoại

Truy cập /admin trực tiếp. Trang yêu cầu đăng nhập nếu chưa có phiên. Tài khoản Customer không có quyền vào dashboard. Dùng tài khoản phát triển ở trên hoặc tài khoản nhân viên đã cấp quyền.

Đăng ký bằng email tại mục Tài khoản yêu cầu số di động Việt Nam. POST /api/auth/register nhận name, email, password, phone và trả về challengeId. POST /api/auth/register/confirm nhận challengeId, code. Chỉ khi xác nhận thành công mới tạo tài khoản. Số điện thoại xác nhận riêng với email. Tài khoản cũ không cần đăng ký lại.

- Chế độ local chỉ dùng trên máy phát triển, API lắng nghe 127.0.0.1, PostgreSQL cục bộ và NODE_ENV khác production. Đặt SMS_MODE=local rồi khởi động lại API. Mở tệp .sms-dev/<challengeId>.txt mà màn hình xác nhận chỉ ra. Không gửi SMS và không đánh dấu số điện thoại đã xác minh thật. Không dùng chế độ này trên máy chủ công khai.
- Để gửi SMS thật, tạo dịch vụ [Twilio Verify](https://www.twilio.com/docs/verify/api/verification) có SMS, kiểm tra quyền gửi tới Việt Nam và hạn mức tài khoản. Đặt SMS_MODE=twilio, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID trong .env phía API rồi khởi động lại API. Không chia sẻ khóa, không dùng NEXT_PUBLIC. Xác nhận qua [Verification Check](https://www.twilio.com/docs/verify/api/verification-check). Tin nhắn thật có thể phát sinh phí. Nếu chưa có khóa, hệ thống báo lỗi và không tự chuyển sang mã thử.
- Mã hết hạn sau 5 phút, tối đa 5 lượt nhập. Gửi lại sau 60 giây sẽ thay phiên xác nhận. Không đưa mã thử lên Git hoặc vào container.

## Tích hợp tùy chọn

Khai báo ở backend, sau đó khởi động lại. API_ORIGIN và PUBLIC_URL của frontend cần đặt trước khi build. Không thêm tiền tố NEXT_PUBLIC vào khóa bí mật.

| Cấu hình | Hoạt động |
| --- | --- |
| OPENAI_API_KEY, OPENAI_MODEL | Chạy npm run index:ai để tạo embedding cho sản phẩm chưa có vector. Có thể phát sinh phí. Quản trị có thể lập lại chỉ mục từng mẫu, sinh SEO, mô tả và phân tích phản hồi. |
| GOOGLE_CLIENT_ID | Thêm đúng origin vào cấu hình Google. Backend xác minh ID token. |
| SMTP_URL, MAIL_FROM | Gửi xác nhận đơn và mã đặt lại mật khẩu, xác minh email. |
| CLOUDINARY_URL | Upload ảnh PNG, JPEG hoặc WebP qua admin. |
| VNP_TMN, VNP_SECRET | Adapter VNPay sandbox. IPN dùng GET /api/payments/vnpay. |
| MOMO_PARTNER, MOMO_ACCESS, MOMO_SECRET | Adapter MoMo test. IPN dùng POST /api/payments/momo. |
| PAYOS_TEST_ORIGIN, PAYOS_CLIENT, PAYOS_KEY, PAYOS_CHECKSUM | Adapter giao thức payOS cho máy chủ kiểm thử tương thích do đơn vị tích hợp cung cấp. Domain payos.vn bị chặn để tránh gửi lệnh thật. Webhook POST /api/payments/payos. |

Các cổng trực tuyến cần PUBLIC_URL HTTPS truy cập được từ hệ thống test. Chưa xác nhận tương thích qua tài khoản merchant. Không cấu hình thì chỉ có COD. Xem quy trình đối soát trong [hướng dẫn vận hành](docs/operations.md).

Không có khóa AI, giao diện ghi rõ chế độ tìm theo từ khóa. Giá, ảnh và tồn kho trên thẻ lấy từ PostgreSQL. Gợi ý dùng hành vi, danh mục, giá, sản phẩm phổ biến và vector khi đã lập chỉ mục. Chỉ gửi nội dung trò chuyện, thông tin sản phẩm và phản hồi cần thiết tới nhà cung cấp AI khi đã bật. Bấm kính lúp để tìm theo ảnh. So sánh màu và bố cục trong trình duyệt, không dùng CLIP. Nhập “ngực 86 eo 68” để đối chiếu bảng cỡ. Chưa đo độ chính xác trên người thật.

## Kiểm thử

Cần PostgreSQL cục bộ với tài khoản được phép tạo database nana_test. Giữ web cổng 3000 và API cổng 4000 đang chạy. Chạy npm.cmd run test:setup để biên dịch và tạo database kiểm thử, rồi mở terminal riêng chạy npm.cmd run test:api trên cổng 4100. Các lệnh sau dùng database thử nghiệm và Chrome. Bài kiểm tra URL SEO chỉ đọc trang sản phẩm từ cửa hàng thật. Sau mỗi lần đổi mã, chạy lại test:setup và khởi động lại test:api.

```powershell
npm.cmd test
npm.cmd run e2e
```

## Docker và triển khai

Docker Compose dùng database riêng, không lấy dữ liệu .pgdata. POSTGRES_PASSWORD cần là chuỗi ngẫu nhiên an toàn trong URL. Trên môi trường phát triển trống, dùng lệnh seed sau khi API đã migrate.

```sh
docker compose up --build -d
docker compose exec -e NODE_ENV=development api npm run seed
```

Môi trường thật dùng database riêng, không chạy seed. Sau migrate, cấp tạm ADMIN_EMAIL và ADMIN_PASSWORD (16–64 ký tự) qua secret manager, chạy node dist/prisma/bootstrap.js trong container API một lần để tạo vai trò, phí vận chuyển và quản trị đầu tiên. Gỡ hai biến sau khi hoàn tất. Không đặt SEED_PASSWORD trên production.

- Railway có thể dùng PostgreSQL và service API với Docker target api. Khai báo DATABASE_URL, JWT_SECRET ngẫu nhiên tối thiểu 32 ký tự, PUBLIC_URL và HOST=0.0.0.0. PORT do dịch vụ cung cấp. Kiểm tra migration trước khi quảng bá phiên bản.
- Vercel dùng dự án Next.js trong web, cài dependency từ thư mục cha chứa package-lock.json và cho phép đọc file bên ngoài root. Build từ thư mục gốc bằng npx next build web --webpack hoặc từ web bằng npx next build --webpack. Đặt API_ORIGIN thành URL HTTPS của API không có /api phía cuối. PUBLIC_URL là URL cửa hàng.
- Chưa chạy Docker, Vercel hoặc Railway tại máy phát triển này. Chưa cấp tài khoản hay công khai dữ liệu.

## Trước khi phát hành

Đọc [quy trình vận hành và phần còn giới hạn](docs/operations.md). Kiểm thử các nhà cung cấp với tài khoản sandbox, rà soát bảo mật và xác nhận sao lưu trước khi mở bán.
