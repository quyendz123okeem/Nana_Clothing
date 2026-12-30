import { money } from "../lib";

const statusNames: Record<string, string> = {
  PENDING: "Đang chờ",
  CONFIRMED: "Đã xác nhận",
  SHIPPED: "Đang giao",
  DELIVERED: "Đã giao",
  CANCELLED: "Đã hủy",
  RETURNED: "Đã trả hàng",
  PAID: "Đã thanh toán",
  EXPIRED: "Đã hết hạn",
  FAILED: "Thất bại",
  REVIEW: "Cần kiểm tra",
  LATE_PAYMENT: "Thanh toán muộn",
  REFUND_PENDING: "Đang chờ hoàn tiền",
  REFUNDED: "Đã hoàn tiền",
  REQUESTED: "Đã gửi yêu cầu",
  APPROVED: "Đã duyệt",
  REJECTED: "Đã từ chối",
  RECEIVED: "Đã nhận hàng trả",
};
const roles: Record<string, string> = {
  Customer: "Khách hàng",
  Staff: "Nhân viên",
  Admin: "Quản trị viên",
  "Super Admin": "Quản trị viên cấp cao",
};
const settings: Record<string, string> = {
  shipping: "Phí giao hàng",
  freeFrom: "Ngưỡng miễn phí giao hàng",
  intro: "Giới thiệu",
  contact: "Liên hệ",
  privacy: "Quyền riêng tư",
  policy: "Giao hàng và đổi trả",
};
const actions: Record<string, string> = {
  SAVE: "Lưu",
  DELETE: "Xóa",
  IMPORT: "Nhập",
  PERMISSIONS: "Cập nhật quyền",
  RECONCILE: "Đối soát",
  REFUND_REQUEST: "Yêu cầu hoàn tiền",
  REFUNDED: "Đã hoàn tiền",
};
const date = (value?: string) =>
  value
    ? new Date(value).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        dateStyle: "short",
        timeStyle: "short",
      })
    : undefined;
const method = (value?: string) =>
  value === "COD" ? "Thanh toán khi nhận hàng" : value;
export const statusText = (value?: string) =>
  value && (statusNames[value] || value);
type Row = Record<string, any>;
function actionText(action: string, titles: Record<string, string>) {
  const [verb, ...rest] = action.split(" "),
    target = rest.join(" ");
  return [
    actions[verb] || verb,
    verb === "REFUND_REQUEST" && Number(target) > 0
      ? money(Number(target))
      : titles[target] || roles[target] || target,
  ]
    .join(" ")
    .trim();
}
export function recordTitle(
  kind: string,
  r: Row,
  titles: Record<string, string>,
) {
  switch (kind) {
    case "setting":
      return settings[r.name] || r.name;
    case "productImage":
    case "collectionProduct":
    case "review":
      return r.product?.name || r.productId;
    case "inventoryTransaction":
      return r.variant?.sku || r.variantId;
    case "userRole":
      return r.user?.name || r.userId;
    case "role":
      return roles[r.name] || r.name;
    case "auditLog":
      return actionText(r.action, titles);
    case "return":
    case "payment":
      return r.order?.name || r.orderId;
    case "shipment":
      return r.tracking || r.carrier;
    case "paymentTransaction":
      return r.reference;
    default:
      return r.name || r.sku || r.title || r.code || r.email || titles[kind];
  }
}
type Field = [string, string | number | null | undefined];
function fields(kind: string, r: Row, titles: Record<string, string>): Field[] {
  const p = kind === "return" ? r.order : r;
  switch (kind) {
    case "category":
    case "brand":
    case "collection":
    case "color":
      return [["Tên", r.name]];
    case "size":
      return [
        ["Kích cỡ", r.name],
        ["Số đo", r.guide || "Chưa cập nhật"],
      ];
    case "banner":
      return [
        ["Tiêu đề", r.title],
        ["Liên kết", r.href],
        ["Đường dẫn ảnh", r.url],
      ];
    case "productImage":
      return [
        ["Sản phẩm", r.product?.name],
        ["Mã sản phẩm", r.productId],
        ["Đường dẫn ảnh", r.url],
      ];
    case "collectionProduct":
      return [
        ["Bộ sưu tập", r.collection?.name || r.collectionId],
        ["Sản phẩm", r.product?.name],
        ["Mã sản phẩm", r.productId],
      ];
    case "productVariant":
      return [
        ["Sản phẩm", r.product?.name],
        ["Mã SKU", r.sku],
        ["Màu", r.color?.name],
        ["Kích cỡ", r.size?.name],
        ["Tồn kho", r.stock],
      ];
    case "inventoryTransaction":
      return [
        ["Sản phẩm", r.variant?.product?.name],
        ["Mã SKU", r.variant?.sku],
        ["Màu", r.variant?.color?.name],
        ["Kích cỡ", r.variant?.size?.name],
        [r.delta < 0 ? "Xuất kho" : "Nhập kho", Math.abs(r.delta)],
        ["Lý do", r.reason],
      ];
    case "coupon":
      return [
        ["Mã", r.code],
        ["Mức giảm", r.percent + "%"],
        [
          "Trạng thái",
          !r.active
            ? "Đã tắt"
            : Date.parse(r.expires) < Date.now()
              ? "Đã hết hạn"
              : "Đang áp dụng",
        ],
        ["Hết hạn", date(r.expires)],
      ];
    case "setting":
      return [
        ["Cấu hình", settings[r.name] || r.name],
        [
          "Giá trị",
          ["shipping", "freeFrom"].includes(r.name)
            ? money(Number(r.value))
            : r.value,
        ],
      ];
    case "review":
      return [
        ["Sản phẩm", r.product?.name],
        ["Khách hàng", r.user?.name || r.userId],
        ["Đánh giá", r.rating + " / 5"],
        ["Nội dung", r.body],
      ];
    case "user":
      return [
        ["Họ tên", r.name],
        ["Email", r.email],
        ["Xác minh", r.verified ? "Đã xác minh" : "Chưa xác minh"],
        [
          "Vai trò",
          r.userRoleList
            .map((u: Row) => roles[u.role.name] || u.role.name)
            .join(", ") || "Chưa phân quyền",
        ],
      ];
    case "userRole":
      return [
        ["Tài khoản", r.user?.name || r.userId],
        ["Vai trò", roles[r.role?.name] || r.role?.name || r.roleId],
      ];
    case "role":
      return [["Vai trò", roles[r.name] || r.name]];
    case "auditLog":
      return [
        ["Người thực hiện", r.user?.name || r.userId || "Hệ thống"],
        ["Thao tác", actionText(r.action, titles)],
        ["Đối tượng", r.target],
      ];
    case "payment":
    case "paymentTransaction":
      return [
        ["Mã đơn", r.orderId || r.payment?.orderId],
        ["Khách hàng", r.order?.name],
        ["Tham chiếu", r.reference],
        ["Phương thức", method(r.method || r.payment?.method)],
        ["Số tiền", money(r.amount)],
        ["Trạng thái", statusText(r.status)],
        ["Hết hạn", date(r.expiresAt)],
      ];
    case "shipment":
      return [
        ["Mã đơn", r.orderId],
        ["Người nhận", r.order?.name],
        ["Đơn vị giao", r.carrier],
        ["Mã vận đơn", r.tracking],
        ["Trạng thái", statusText(r.status)],
      ];
    case "order":
    case "home":
    case "return":
      return [
        ["Mã đơn", p.id],
        ["Khách hàng", p.name],
        ["Điện thoại", p.phone],
        ["Email", p.email],
        ["Địa chỉ", p.line],
        ["Đơn hàng", statusText(p.status)],
        ["Lý do trả", r.reason],
        ["Xử lý đổi trả", kind === "return" ? statusText(r.status) : null],
        ["Ngày nhận lại", date(r.receivedAt)],
        [
          "Nhập lại kho",
          kind === "return" ? (r.restocked ? "Đã nhập" : "Chưa nhập") : null,
        ],
        ...p.orderItemList.map((item: Row, i: number): Field => [
          "Sản phẩm " + (i + 1),
          item.title + " · " + item.quantity + " × " + money(item.price),
        ]),
        ["Giao hàng", money(p.shipping)],
        ["Giảm giá", money(p.discount)],
        ["Tổng cộng", money(p.total)],
        ["Phương thức", method(p.paymentList?.method)],
        ["Thanh toán", statusText(p.paymentList?.status)],
        ["Vận chuyển", p.shipmentList?.carrier],
        ["Mã vận đơn", p.shipmentList?.tracking],
      ];
    default:
      return [];
  }
}
export function RecordDetails({
  kind,
  row,
  titles,
}: {
  kind: string;
  row: Row;
  titles: Record<string, string>;
}) {
  const values: Field[] = [
    ...fields(kind, row, titles),
    ["Ngày tạo", date(row.createdAt)],
    ["Cập nhật", date(row.updatedAt)],
  ];
  return (
    <details className="productDetails recordDetails">
      <summary>Chi tiết</summary>
      {["banner", "productImage"].includes(kind) && row.url && (
        <img
          className="recordPreview"
          loading="lazy"
          src={row.url}
          alt={recordTitle(kind, row, titles)}
        />
      )}
      <dl>
        {values
          .filter(([, v]) => v != null && v !== "")
          .map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
    </details>
  );
}
