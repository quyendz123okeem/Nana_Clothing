# NA&NA Clothing — Kiểm tra cửa hàng ngày 29/12/2026

## Chọn môi trường

| Mục đích | Web | API | Dữ liệu |
|---|---|---|---|
| Xem danh mục gốc | http://127.0.0.1:3000 | 4000 | Cấu hình hiện có |
| Thử đặt hàng và chỉnh kho | http://localhost:3200 | 4200 | nana_preview |
| Kiểm thử tích hợp tự động | Playwright chuyển yêu cầu qua tests/browser.ts | 4100 | nana_test |

Trong cửa hàng gốc có 57 mã thuộc phạm vi kinh doanh, 167 bản ghi ảnh và 0 biến thể. Có 44 sản phẩm đủ điều kiện xem mẫu. Muốn nhận đơn thật, nhân viên cần kiểm kê và nhập đúng số lượng theo từng tổ hợp màu và cỡ ở Quản trị → Sản phẩm → Tồn kho. Không dùng dữ liệu mô phỏng làm số lượng bán thật.

Mở môi trường thử bằng tên miền localhost để tách cookie với 127.0.0.1. Kiểm tra dòng “MÔI TRƯỜNG THỬ” trước khi thao tác. Trang quản trị dùng http://localhost:3200/admin. Tài khoản thử là customer@nana.test và admin@nana.test với mật khẩu lưu trong SEED_PASSWORD của máy phát triển. Không chia sẻ mật khẩu hoặc đưa môi trường thử lên Internet.

## Cách chạy lại

1. Khởi động PostgreSQL cục bộ và biên dịch backend bằng `node node_modules/typescript/bin/tsc`.
2. Chạy `npm run preview:seed`. Chương trình đọc thông tin hàng, ảnh, tên nhóm và thương hiệu từ cơ sở dữ liệu cục bộ, sau đó áp dụng migration và tạo dữ liệu riêng trong nana_preview. Chỉ thêm các mã chưa có. Chạy lại không phục hồi tồn kho đã mua.
3. Mở hai tiến trình `npm run preview:api` và `npm run preview:web`. Khóa xác thực thử được tạo mới lúc khởi động API. Đăng nhập lại sau khi khởi động lại API thử.
4. Mở /san-pham/V160, chọn Đen / M, thêm vào giỏ, tăng giảm số lượng, thử xóa rồi thêm lại. Giá 415.000 đồng, phí giao hàng 30.000 đồng, mã QA10 giảm 41.500 đồng. Tổng tiền một chiếc là 403.500 đồng. Hai chiếc vượt ngưỡng 699.000 đồng nên miễn phí giao hàng. Kiểm tra lại số lượng sau khi đặt COD.
5. Khi chạy các bài tự động, khởi động thêm API chính, web chính, `npm run test:setup` và `npm run test:api`. Những bài tạo đơn chỉ dùng cơ sở dữ liệu thử. Bài kiểm tra AI trên cửa hàng gốc tạo phiên tư vấn ẩn danh.

## Nguyên nhân và thay đổi

| Nhóm | Nguyên nhân | Thay đổi và giới hạn |
|---|---|---|
| Kho và COD | Danh mục chưa khai báo biến thể. Giỏ trình duyệt giữ thông tin cũ, API lưu giỏ trước đây không đối chiếu tồn. | Tạo 440 biến thể giả lập cho 44 mã ở kho thử. Kiểm tra giỏ phía máy chủ, tải lại thông tin khi mở giỏ, đổi tab hoặc nhận thông báo quản trị. Báo giá dùng dữ liệu từ máy chủ. So sánh thêm giá và số lượng từng dòng do giao diện gửi, giữ cơ chế trừ kho có điều kiện và khóa chống trùng. |
| Tìm kiếm | API nhận được q nhưng loại từ chứa số. Khi danh sách từ rỗng, mọi hàng đều thỏa. | Chuẩn hóa tiếng Việt, đối chiếu mã và tên, ưu tiên SKU, lọc trước khi phân trang. Không dùng điểm ngữ nghĩa để đưa hàng không khớp vào tìm kiếm thông thường. API và trình duyệt dùng no-store. |
| Trợ lý | Biểu thức V1 bắt đầu từ V160 rồi coi phần còn lại là số đo. | Loại mã khỏi phần đọc số đo ở cả tin hiện tại và lịch sử. Tách đơn vị tiền, số lượng và số đo, kiểm tra hai khoảng ngực và eo, hỏi tiếp khi thiếu. Phản hồi dịch vụ bên ngoài được kiểm tra bằng mô phỏng. |
| Trạng thái tải | Số lượng cũ vẫn hiển thị khi chuyển bộ lọc, lịch sử khởi tạo bằng mảng rỗng. | Chờ khôi phục URL, không hiện tổng cũ khi tải, ẩn phân trang cũ, kiểm tra thứ tự phản hồi và tách lỗi khỏi trạng thái trống. |
| Giao diện | Trang chi tiết riêng chỉ có liên kết chuyển về giỏ. Chất liệu được lấy nguyên chuỗi mô tả. | Dùng chung thành phần cửa hàng, thư viện ảnh, bảng cỡ, yêu thích, tư vấn và mua. Tách tên chất liệu để lọc, giữ nguyên mô tả gốc. Bổ sung nhãn và kiểm tra biểu mẫu tiếng Việt. |
| Môi trường | Dữ liệu kiểm thử cũ phân nhóm khác với cấu hình hiện tại. Webpack từng lỗi khi build lặp trên Windows. | Chỉ cập nhật các SKU khởi tạo cũ thuộc nana_test. Tắt cache Webpack khi build production trên Windows. |

## Tệp thay đổi

- API và nghiệp vụ — `api/catalog.ts`, `api/product-search.ts`, `api/stylist.ts`, `api/shopping.ts`, `api/orders.ts`.
- Giao diện — `web/app/page.tsx`, `web/app/storefront.tsx`, `web/app/layout.tsx`, `web/app/style.css`, `web/app/validation.tsx`, `web/app/account.tsx`, `web/app/signup.tsx`, `web/app/tracking.tsx`, `web/app/san-pham/[id]/page.tsx`, `web/app/san-pham/[id]/product.css`.
- Cấu hình, môi trường và kiểm thử — `package.json`, `web/next.config.mjs`, `tests/preview.cjs`, `tests/preview-web.cjs`, `tests/setup.cjs`, `tests/store.test.ts`, `tests/stylist.test.ts`, `tests/buyer-intent.test.ts`, `tests/qa-catalog.spec.ts`, `tests/lint-qa.cjs`.
- Biên bản — `docs/QA-NA-NA.md`.

## Kết quả chạy

- Kiểm tra mã nguồn bằng ESLint với 15 quy tắc bắt lỗi trên 64 tệp TypeScript, TSX và CJS. Không phát hiện lỗi thuộc bộ quy tắc này. Công cụ được cài riêng trong test-results/lint.
- TypeScript cho backend, kiểm thử và frontend đều trả mã thoát 0. Next.js build production bằng Webpack thành công.
- Node.js có 30/30 bài đạt trong store.test, stylist.test và buyer-intent.test. Có kiểm tra tính lại giá, tranh mua hàng cuối, đặt trùng, hủy và hoàn hàng, quyền khách hàng và nhánh dự phòng khi AI lỗi. Không có khóa dịch vụ OpenAI thật để đo chất lượng câu do dịch vụ tạo ra.
- Kiểm tra trên trang đang chạy tại /?shop=1&q=s034 thấy một thẻ S034. Gõ vào ô tìm kiếm trả AD024 đúng một mã, zzzzkhongcomau123 đúng 0, ao dai đúng 14 trên danh mục hiện tại. Sau khi tải lại trang yêu thích của khách vãng lai vẫn được lưu trong phiên trình duyệt thử.
- Các lượt chạy có tạo đơn COD trong cơ sở dữ liệu thử. Dữ liệu kho thử thay đổi theo các đơn này. Không có cuộc gọi thanh toán trực tuyến hoặc SMS thật trong các ca đặt hàng thử.

- Chrome và API qua Playwright đạt 21/21 bài trong 5 tệp đã chọn. Đã đo chiều rộng tài liệu ở 360, 390, 768, 1024 và 1440 px, kiểm tra chuyển ảnh, bảng cỡ, nút AI, chuyển danh mục khi phản hồi đến muộn, lịch sử đơn khi chờ, từ chối đánh giá sai quyền và ghi kho đồng thời. Đã xác minh máy chủ từ chối yêu cầu có tổng tiền hoặc giá dòng sai, kiểm tra phí vận chuyển cả hai phía của ngưỡng và số lượng tồn sau khi đặt COD.
- Đối chiếu hai địa chỉ sau cùng cho kết quả cổng 3000 có 44 mẫu hiển thị với 0 biến thể. Cổng 3200 có 44 mẫu với 440 biến thể. Cờ preview lần lượt là false và true.
- Nhật ký chạy lưu tại `test-results/final-checks.log`, `test-results/regression-final.log`, `test-results/final-browser.log`, `test-results/build-final.log` và `test-results/smoke.log`. Next.js tự sinh lại next-env.d.ts và tsconfig.tsbuildinfo.

### Các lệnh kiểm tra

```powershell
npm.cmd install --prefix test-results/lint --no-fund --no-audit eslint@9 @typescript-eslint/parser@8
node tests/lint-qa.cjs
node node_modules/typescript/bin/tsc
node node_modules/typescript/bin/tsc -p web --noEmit
node node_modules/next/dist/bin/next build web --webpack
node --test --test-concurrency=1 -r ./tests/env.cjs dist/tests/store.test.js dist/tests/stylist.test.js dist/tests/buyer-intent.test.js
node node_modules/@playwright/test/cli.js test tests/qa-catalog.spec.ts tests/stock.spec.ts tests/catalog-groups.spec.ts tests/filters.spec.ts tests/reviews.spec.ts --reporter=list --output=test-results/final-browser
```
