import { test, after } from "node:test";
import assert from "node:assert/strict";
import { Catalog, budget } from "../api/catalog";
import { db, env } from "../api/core";
import { preferences, accepts } from "../api/stylist";
const app = new Catalog(),
  tokens = new Set<string>();
assert.equal(new URL(env.DATABASE_URL!).pathname, "/nana_test");
async function ask(message: string, session?: string) {
  const a = await app.chat({ message, session }, "");
  tokens.add(a.session);
  return a;
}
after(async () => {
  const where = { token: { in: [...tokens] } };
  await db.chatMessage.deleteMany({ where: { session: where } });
  await db.chatSession.deleteMany({ where });
  await db.$disconnect();
});
test("Ngân sách, tồn cùng biến thể, loại trừ màu", () => {
  assert.equal(budget("Mình có 500k"), 500000);
  assert.equal(budget("dưới 500.000đ"), 500000);
  assert.equal(budget("tầm 1,2 triệu"), 1200000);
  const p = {
    name: "Áo thun",
    description: "",
    productVariantList: [
      { stock: 0, color: { name: "Đen" }, size: { name: "M" } },
      { stock: 2, color: { name: "Trắng" }, size: { name: "M" } },
    ],
  };
  assert.equal(accepts(p, preferences([], "áo thun đen size M")), false);
  assert.equal(accepts(p, preferences([], "áo thun không lấy đen")), true);
});
test("Gợi ý thật theo loại, ngân sách, màu và cỡ", async () => {
  const a = await ask("Áo thun đen size M dưới 300k");
  assert.ok(a.items.length > 0 && a.items.length <= 3);
  for (const p of a.items) {
    assert.match(p.name, /Áo thun/);
    assert.ok(p.priceNow <= 300000);
    assert.ok(
      p.productVariantList.some(
        (v) => v.size.name === "M" && v.color.name === "Đen" && v.stock > 0,
      ),
    );
  }
  assert.equal((await ask("đổi sang màu đỏ", a.session)).items.length, 0);
  assert.equal((await ask("Váy dưới 100k")).items.length, 0);
});
test("Hỏi tiếp theo giá, tách phiên, đổi loại", async () => {
  const a = await ask("Gợi ý đồ đi làm");
  assert.ok(a.items.length);
  const b = await ask("Có mẫu nào rẻ hơn không?", a.session);
  assert.ok(b.items.length);
  for (const p of b.items) {
    assert.ok(p.priceNow < a.items[0].priceNow);
    assert.match(p.description || "", /đi làm/);
  }
  assert.equal((await ask("rẻ hơn")).items.length, 0);
  assert.ok((await ask("Tìm áo khoác", a.session)).items.length);
});
test("Lọc theo ngân sách và số đo trong cùng một câu", async () => {
  const result = await ask("Áo thun đen dưới 300k, ngực 88 eo 70");
  assert.ok(result.items.length > 0);
  for (const p of result.items) {
    assert.ok(p.priceNow <= 300000);
    assert.ok(p.productVariantList.length);
    assert.ok(
      p.productVariantList.every(
        (v) => v.stock > 0 && v.color.name === "Đen" && v.size.name === "M",
      ),
    );
  }
  const changed = await ask("Đổi sang màu trắng", result.session);
  assert.ok(changed.items.length);
  assert.ok(
    changed.items.every((p) =>
      p.productVariantList.every(
        (v) => v.color.name === "Trắng" && v.size.name === "M",
      ),
    ),
  );
});
test("Hỏi cỡ qua hai lượt", async () => {
  const a = await ask("ngực 88");
  assert.match(a.reply, /vòng eo/i);
  assert.match((await ask("eo 70", a.session)).reply, /size M/);
});
test("Mô phỏng OpenAI, chặn giá bịa và dự phòng khi lỗi", async () => {
  const original = global.fetch;
  const key = env.OPENAI_API_KEY;
  try {
    env.OPENAI_API_KEY = "mock";
    let result = "Chọn phom suông để thoải mái hơn.";
    global.fetch = async (url) =>
      String(url).endsWith("embeddings")
        ? Response.json({ data: [{ embedding: [] }] })
        : Response.json({ choices: [{ message: { content: result } }] });
    const a = await ask("áo thun");
    assert.equal(a.mode, "OpenAI");
    assert.ok(a.reply.includes(result));
    result = "Giá 15 đồng";
    assert.equal((await ask("áo thun")).mode, "Cục bộ");
    global.fetch = async () => {
      throw Error("offline");
    };
    const b = await ask("áo thun");
    assert.equal(b.mode, "Cục bộ");
    assert.ok(b.items.length);
  } finally {
    global.fetch = original;
    env.OPENAI_API_KEY = key;
  }
});

test("Cỡ 2XL và phạm vi bán hàng", async () => {
  const options = await app.options();
  assert.deepEqual(
    options.sizes.map((s) => s.name),
    ["S", "M", "L", "XL", "2XL"],
  );
  assert.ok(!options.categories.some((c) => c.name === "Phụ kiện"));
  for (const q of ["áo size 2XL", "cỡ XXL", "2XL"])
    assert.equal(preferences([], q).size, "2XL");
  assert.match((await ask("ngực 100 eo 82")).reply, /size 2XL/);
  assert.match((await ask("có freesize không")).reply, /5 size/);
  const bag = await ask("tìm túi xách");
  assert.equal(bag.items.length, 0);
  assert.match(bag.reply, /chưa bán phụ kiện/);
});
