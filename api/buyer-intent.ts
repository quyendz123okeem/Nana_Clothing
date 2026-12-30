import { normalize } from "./stylist";

// Vietnamese examples authored for NA&NA. No customer messages are used for training.
export const examples = {
  contact:
    "địa chỉ shop|shop ở đâu|cửa hàng ở đâu|qua thử đồ ở đâu|xin số điện thoại shop|hotline shop|xin địa chỉ cửa hàng",
  social: "link shopee|xin link tiktok|có bán trên shopee không|tiktok shop",
  inspection:
    "được kiểm hàng không|được xem hàng trước khi trả tiền không|có được đồng kiểm không|không ưng gửi lại bưu tá được không|kiểm tra hàng trước khi thanh toán",
  quality:
    "sao giá cao thế|đắt quá|giá cao vậy|vải có tốt không|chất lượng thế nào",
  offer:
    "có mã giảm giá không|cho xin voucher|giảm thêm được không|có khuyến mãi gì|bớt cho chị chút",
  unsure:
    "chưa rõ|dạ em chưa biết ạ|không biết số đo|mình chưa đo bao giờ|k rõ lắm|chị không nhớ|chưa đo|ko có thước|em không chắc nữa|chưa biết nữa|không biết đo thế nào|không có số đo",
  measure:
    "chỉ mình cách đo|đo sao vậy|đo vòng ngực ở đâu|đo thế nào|hướng dẫn đo|đo eo kiểu gì|cách lấy số đo|đo giúp em với",
  size: "cao mét rưỡi mặc size gì|chị nặng bao nhiêu thì vừa|chị hay mặc size m|chị phân vân giữa hai size|tư vấn size|mặc cỡ nào|chọn size nào|mặc vừa không|vừa em không|mặc sz gì|mình mặc size gì|cao nặng mặc gì|xem bảng size|có vừa ko|em mặc lọt không|mình nên lấy cỡ nào",
  price:
    "giá bao nhiêu|giá sao|bao tiền|xin giá|giá bn|nhiêu vậy|ib giá|báo giá|bao nhiêu tiền|xin giá với ạ|nhiêu tiền vậy shop|giá nhiêu",
  material:
    "chất liệu gì|vải gì|chất gì thế|làm bằng gì|may bằng vải gì|vải có co giãn không|dày hay mỏng|mấy lớp|vải nóng không|chất có mềm không",
  stock:
    "còn hàng không|có sẵn ko|còn size m không|có màu nào|có những màu gì|còn màu đen k|màu gì vậy|có sẵn size gì|hết chưa|còn không|có mấy màu|còn sz l ko|còn mẫu này không",
  buy: "chốt đơn|đặt hàng thế nào|mua ở đâu|lấy cho chị|mình muốn mua|đặt sao|cho em đặt|chốt cho em|làm sao để mua|mua luôn|cho mình lấy mẫu này",
  shipping:
    "phí ship|ship bao nhiêu|tiền vận chuyển|có freeship không|miễn phí giao hàng|ship hết bao nhiêu|cước vận chuyển|ship tỉnh không|ship về hà nội bao tiền|bao giờ nhận được|mấy ngày tới|giao hàng bao lâu",
  returns:
    "đổi trả thế nào|có được đổi không|đổi size được ko|không vừa có đổi được không|trả hàng|hủy đơn|chính sách đổi trả|hủy đơn thế nào",
  payment:
    "thanh toán thế nào|có cod không|nhận hàng trả tiền được ko|chuyển khoản được không|ship cod|thanh toán khi nhận hàng",
  thanks:
    "cảm ơn|cảm ơn shop|ok cảm ơn nha|thanks|cám ơn bạn|dạ cám ơn ạ|cảm ơn nhiều",
  greet:
    "chào shop|hello|hi|alo|shop ơi|xin chào|shop có đó không|chào bạn|ad ơi",
  other:
    "mẫu khác|đổi mẫu|xem thêm|còn cái khác không|kiểu khác|mẫu nào khác|thêm vài mẫu nữa|xem tiếp|cho xem mẫu khác",
  search:
    "tìm váy|áo dài đi tiệc|đầm dự tiệc|tìm set bộ|cho xem áo dài|cần đồ đi làm|có váy không|tìm áo|có set nào không|set bộ đi chơi|có mẫu nào rẻ hơn|mẫu nào dưới 500k|mẫu rẻ hơn|tìm đồ công sở|gợi ý váy đi đám cưới|áo thun đen|váy màu hồng",
};
type Intent = keyof typeof examples;
export function words(s: string) {
  return normalize(s)
    .replace(/\b(ad|mt|s|v)[ -]?\d{3}\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\b(khong|ko|khum|hok|hongg|khongg|k)\b/g, "khong")
    .replace(/\bsz\b/g, "size")
    .replace(
      /\b(minh|em|toi|chi|ban|da|a|nhe|nha|oi|shop|voi|nay|vay a)\b/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}
// Fit a TF-IDF nearest-neighbour classifier on word unigrams and bigrams at startup.
function features(s: string) {
  const tokens = words(s).split(" ").filter(Boolean);
  return [
    ...new Set([
      ...tokens,
      ...tokens.slice(1).map((x, i) => tokens[i] + " " + x),
    ]),
  ];
}
const training = Object.entries(examples).flatMap(([label, raw]) =>
  raw.split("|").map((q) => ({ label: label as Intent, terms: features(q) })),
);
const df = new Map<string, number>();
for (const row of training)
  for (const term of row.terms) df.set(term, (df.get(term) || 0) + 1);
function vector(terms: string[]) {
  const v = new Map(
    terms.map(
      (term) =>
        [
          term,
          Math.log((training.length + 1) / (1 + (df.get(term) || 0))) + 1,
        ] as const,
    ),
  );
  const length = Math.hypot(...v.values()) || 1;
  for (const [k, w] of v) v.set(k, w / length);
  return v;
}
const model = training.map((row) => ({
  label: row.label,
  v: vector(row.terms),
}));
export function classify(text: string): Intent | "unknown" {
  const q = vector(features(text));
  let best = 0.45,
    label: Intent | "unknown" = "unknown";
  for (const row of model) {
    let similarity = 0;
    for (const [word, weight] of row.v)
      similarity += weight * (q.get(word) || 0);
    if (similarity > best) {
      best = similarity;
      label = row.label;
    }
  }
  return label;
}
