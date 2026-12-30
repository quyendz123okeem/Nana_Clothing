import { contact, shopChart } from "./shop-chart";
import { normalize } from "./stylist";
import type { conversation } from "./shopping";

type Product = {
  id: string;
  material: string;
  name: string;
  description: string;
  category: { name: string };
};
export function shopReply(
  c: ReturnType<typeof conversation>,
  p: Product | null,
) {
  const { q, intent } = c;
  if (/\b(tiktok|tik tok|shopee|shoppe|shope)\b/.test(q) || intent === "social")
    return (
      "Dạ chị xem mẫu trên TikTok " +
      contact.tiktok +
      " hoặc đặt qua Shopee " +
      contact.shopee +
      " nhé."
    );
  if (
    /\b(dia chi (cua )?(shop|cua hang)|shop (minh |o )?o dau|shop nam o dau|sdt shop|hotline|den (thu|xem)|so dien thoai (cua )?shop)\b/.test(
      q,
    ) ||
    (intent === "contact" &&
      !/giao|nhan hang|doi dia chi|tai khoan|don hang|ma giam/.test(q))
  )
    return (
      "Dạ shop em ở " +
      contact.address +
      ". Chị ghé thử đồ thì gọi em trước qua số " +
      contact.phone +
      " nhé."
    );
  if (
    /\b(stk|so tai khoan|tai khoan (ngan hang|chuyen khoan)|bidv|xin thong tin chuyen khoan)\b/.test(
      q,
    )
  )
    return (
      "Dạ tài khoản của shop là BIDV 8636389888, chủ tài khoản HO KINH DOANH NANA CLOTHING. Chị đối chiếu tên người nhận và xác nhận đơn với shop qua " +
      contact.phone +
      " trước khi chuyển nhé. Chị đừng gửi mã OTP vào đây ạ."
    );
  if (
    /\b(dong kiem|kiem (tra )?(hang|do)|xem hang truoc|tra (cho |lai cho )?(buu ta|shipper)|khong ung|mo hang)\b/.test(
      q,
    ) ||
    intent === "inspection"
  )
    return "Dạ chị được kiểm tra hàng trước khi thanh toán ạ. Nếu không ưng, chị gửi lại cho bưu tá ngay lúc nhận và hỗ trợ shop 30.000 ₫ phí vận chuyển nhé.";
  if (
    (/chan vay/.test(q) || /chan vay/.test(normalize(p?.name || ""))) &&
    /dai|lot|quan (ben )?trong|bao nhieu cm/.test(q)
  ) {
    const i = shopChart.findIndex(
      (r) => r.name === (c.current.size || c.casualSize),
    );
    const actual = p?.description.match(/chân váy dài\s*\d+\s*cm/i)?.[0];
    return (
      "Dạ " +
      (actual ||
        (i >= 0
          ? "chân váy size " +
            shopChart[i].name +
            " dài khoảng " +
            (38 + i) +
            " cm"
          : "chân váy size S dài khoảng 38 cm, mỗi size tiếp theo dài thêm 1 cm")) +
      ". Bên trong có lót quần chị nhé." +
      (p && !actual
        ? " Đây là số đo chung, chị nhắn shop để kiểm tra riêng mẫu " +
          p.id +
          " nhé."
        : "")
    );
  }
  if (
    /ma (giam gia|uu dai)|voucher|khuyen mai|giam (cho|them|duoc)|bot (cho|gia|duoc)/.test(
      q,
    ) ||
    intent === "offer"
  )
    return "Chị có mã ưu đãi thì nhập ở bước thanh toán giúp em nhé. Chị xem số tiền được giảm và phí giao hàng trước khi xác nhận đơn ạ.";
  if (
    /dat (qua|the|vay)|gia cao|sao (mac|dat)|chat luong|gia chat/.test(q) ||
    intent === "quality"
  )
    return (
      (p ? "Dạ mẫu " + p.id + " bên em dùng " + p.material + ". " : "") +
      "Chị muốn xem kỹ phần vải hay đường may ạ? Nếu giá hơi cao, chị cho em xin khoảng tiền chị định mua để em tìm mẫu khác nhé."
    );
  if (
    intent === "material" ||
    /chat (vai|lieu)|vai (gi|nao|co)|co gian|may lop|day hay mong|nhan khong/.test(
      q,
    )
  ) {
    const group =
      p?.category.name ||
      (/ao dai/.test(q)
        ? "Áo dài"
        : /set/.test(q)
          ? "Set bộ"
          : /vay|dam/.test(q)
            ? "Váy Đầm"
            : "");
    const kind =
      group === "Áo dài"
        ? "gấm"
        : group === "Váy Đầm" || group === "Set bộ"
          ? "chéo Ý"
          : "";
    if (!p)
      return kind
        ? "Dạ bên em có " +
            group.toLowerCase() +
            " vải " +
            kind +
            ", mềm mịn, co giãn nhẹ và ít nhăn. Chị gửi em mã mẫu chị ưng để em xem đúng chất vải nhé."
        : "Chị đang xem mẫu nào ạ? Chị gửi em mã để em xem đúng chất vải nhé.";
    const known = kind && normalize(p.material).includes(normalize(kind));
    return (
      "Dạ mẫu " +
      p.id +
      " bên em dùng " +
      p.material +
      " ạ." +
      (known
        ? " Vải mềm mịn, co giãn nhẹ và ít nhăn chị nhé."
        : /gian|mem|mong|nhan|nong/.test(q)
          ? " Riêng đặc tính này em chưa có thông tin chắc chắn, chị gọi " +
            contact.phone +
            " để shop kiểm tra giúp chị nhé."
          : "")
    );
  }
  if (!p && /co (may|nhung|cac|bao nhieu) (size|co)|may size/.test(q))
    return "Dạ bên em có 5 size S, M, L, XL và 2XL. Chị cao bao nhiêu, nặng bao nhiêu để em xem size cho chị ạ?";
  return "";
}
