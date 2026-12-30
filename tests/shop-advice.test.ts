import { test } from "node:test";
import assert from "node:assert/strict";
import { conversation, sizingReply } from "../api/shopping";
import { shopReply } from "../api/shop-reply";
import { weightSize } from "../api/shop-chart";
import { classify } from "../api/buyer-intent";

test("Nhận diện câu hỏi tư vấn của shop khi khách viết không dấu", () => {
  for (const [question, intent] of Object.entries({
    "dia chi cua hang": "contact",
    "xin link tiktok": "social",
    "dong kiem duoc khong": "inspection",
    "gia cao vay": "quality",
    "xin voucher": "offer",
  })) assert.equal(classify(question), intent, question);
});

test("Hai bảng chiều cao và cả hai đầu mỗi khoảng cân nặng", () => {
  for (const [h, ranges] of [
    [
      150,
      [
        [42, 47],
        [48, 54],
        [55, 59],
        [60, 64],
        [65, 69],
      ],
    ],
    [
      161,
      [
        [48, 50],
        [53, 56],
        [57, 62],
        [63, 66],
        [67, 72],
      ],
    ],
  ] as const)
    ranges.forEach((range, i) =>
      range.forEach((kg) =>
        assert.equal(weightSize(kg, h), ["S", "M", "L", "XL", "2XL"][i]),
      ),
    );
  for (const kg of [51, 52, 52.5]) assert.equal(weightSize(kg, 165), undefined);
  assert.equal(weightSize(48), undefined);
  assert.equal(weightSize(53), "M");
  assert.equal(weightSize(53, 171), undefined);
});
for (const [q, size] of Object.entries({
  "1m52 48kg": "M",
  "m65 48 ký": "S",
  "cao 152 nặng 48": "M",
  "1,62m 55 kg": "M",
  "1m6 52kg": "M",
  "cao 1m65 nặng 69kg": "2XL",
  "1m56 48,5kg": "M",
  "1m55 48": "M",
})) {
  test(q, () => {
    const c = conversation([], q);
    assert.equal(c.byWeight, size);
    assert.equal(c.sizingNow, true);
    assert.doesNotMatch(sizingReply(c, null), /vòng ngực/);
  });
}
test("Giữ đúng mã khi hỏi chiều cao sau cân nặng", () => {
  const user = "V160 48kg";
  const a = sizingReply(conversation([], user), null);
  assert.match(a, /cao bao nhiêu/);
  const b = conversation(
    [
      { role: "user", body: user },
      { role: "assistant", body: a },
    ],
    "165",
  );
  assert.equal(b.byWeight, "S");
  assert.equal(b.focus, "V160");
});
test("Hỏi riêng từng số đo và đối chiếu vòng mông", () => {
  const c = conversation([], "86-68-92");
  assert.equal(c.hip, "92");
  assert.match(
    sizingReply(c, "Theo bảng cỡ, bạn phù hợp size S (...)"),
    /vòng mông/,
  );
  assert.equal(conversation([], "V160 2 chiếc dưới 500k").kg, undefined);
});
test("Chất vải của mã cụ thể được ưu tiên", () => {
  const answer = shopReply(conversation([], "AD024 chất vải gì"), {
    name: "Áo dài",
    category: { name: "Áo dài" },
    description: "",
    material: "Lụa",
    id: "AD024",
  });
  assert.match(answer, /Lụa/);
  assert.doesNotMatch(answer, /gấm|co giãn/);
});
for (const [q, expected] of Object.entries({
  "địa chỉ shop": /0348822282/,
  "kiểm tra hàng trước khi trả tiền": /30.000/,
  "có mã giảm giá không": /thanh toán/,
  "xin link shopee": /shopee.vn\/2naclothing/,
  "chân váy size XL dài bao nhiêu": /41 cm/,
  "chân váy có quần bên trong không": /lót quần/,
  "cho chị xin stk": /BIDV 8636389888/,
  "áo dài vải gì": /gấm/,
  "set bộ chất vải gì": /chéo Ý/,
})) {
  test(q, () => assert.match(shopReply(conversation([], q), null), expected));
}
test("Không tự cấp ưu đãi", () =>
  assert.doesNotMatch(
    shopReply(conversation([], "xin mã giảm giá"), null),
    /20k|miễn phí|3 tiếng/i,
  ));
