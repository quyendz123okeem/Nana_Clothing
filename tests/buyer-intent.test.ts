import { test } from "node:test";
import assert from "node:assert/strict";
import { classify } from "../api/buyer-intent";
import { conversation } from "../api/shopping";
import { budget } from "../api/stylist";

for (const [message, intent] of Object.entries({
  "Dạ mình chưa rõ ạ": "unsure",
  "em xin giá AD001 với": "price",
  "shop ơi còn sz M ko ạ": "stock",
  "chị muốn mua luôn": "buy",
  "phí ship vậy shop": "shipping",
  "shop ơi chất liệu gì ạ": "material",
  "cho em xem mẫu khác với": "other",
  "đổi size được không shop": "returns",
  "shop có cod ko ạ": "payment",
  "chỉ em cách đo với": "measure",
}))
  test(message, () => assert.equal(classify(message), intent));
test("Phân biệt chọn size với hỏi tồn", () => {
  const history = [
    { role: "user", body: "Tư vấn size AD001 cao 1m52 nặng 48kg" },
    { role: "assistant", body: "Bạn cho mình số đo vòng ngực và vòng eo nhé" },
  ];
  const c = conversation(history, "Dạ mình chưa rõ ạ");
  assert.equal(c.focus, "AD001");
  assert.equal(c.sizingNow, true);
  assert.equal(c.build, "cao 1m52, nặng 48 kg");
  assert.equal(conversation(history, "còn size nào").sizingNow, false);
  assert.equal(conversation(history, "mình mặc size nào").sizingNow, true);
  assert.equal(conversation(history, "đổi sang V119").build, "");
});
test("Ngân sách", () => {
  assert.equal(budget("váy 400k"), 400000);
  assert.equal(budget("1tr2"), 1200000);
  assert.equal(budget("48kg cao 1m52"), undefined);
});

test("Mã hàng, số lượng và tiền không phải số đo", () => {
  for (const text of [
    "Tư vấn size Váy V160 cho tôi",
    "V260 mua 2 chiếc dưới 500k",
    "AD024-DEN-M",
    "V160 48kg cao 1m52",
  ]) {
    const c = conversation([], text);
    assert.equal(c.chest, undefined);
    assert.equal(c.waist, undefined);
  }
  const c = conversation([], "mua V160 2 chiếc tầm 500k");
  assert.equal(c.quantity, 2);
  assert.equal(c.current.max, 500000);
  assert.equal(conversation([], "V160 ngực 86cm eo 68cm").chest, "86");
  assert.equal(conversation([], "V160 ngực 86cm eo 68cm").waist, "68");
  assert.equal(budget("Mình có 2 chiếc V160"), undefined);
  assert.equal(budget("Mình có 2 chiếc V160 dưới 500k"), 500000);
});
