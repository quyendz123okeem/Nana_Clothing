import { shopProduct } from "../api/clothing";
import "dotenv/config";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { totals } from "../api/orders";
import { budget, matchSize } from "../api/catalog";
import { db } from "../api/core";
import { randomUUID } from "node:crypto";
after(() => db.$disconnect());
test("Giảm giá và phí vận chuyển", () => {
  assert.deepEqual(totals(500000, 10, 30000, 699000), {
    total: 480000,
    shipping: 30000,
    discount: 50000,
  });
  assert.equal(totals(699000, 0, 30000, 699000).shipping, 0);
});
test("Chọn cỡ bằng cả hai số đo", () => {
  const sizes = [{ name: "M", guide: "Ngực 85–89, eo 67–71 cm" }];
  assert.match(matchSize("ngực 86 eo 68", sizes)!, /size M/);
  assert.match(matchSize("ngực 87 eo 75", sizes)!, /Chưa có/);
  assert.equal(matchSize("1m75 65kg", sizes), null);
});
test("Nhận diện ngân sách", () => {
  assert.equal(budget("dưới 500.000đ"), 500000);
  assert.equal(budget("dưới 300k"), 300000);
});
const base = process.env.TEST_API || "http://127.0.0.1:4000/api/";
async function req(
  path: string,
  body?: object,
  access?: string,
  cookie?: string,
) {
  const r = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: {
      "content-type": "application/json",
      "x-store": "1",
      ...(cookie ? { cookie } : {}),
      ...(access ? { Authorization: "Bearer " + access } : {}),
    },
    body: JSON.stringify(body),
  });
  return {
    status: r.status,
    data: await r.json(),
    cookie: r.headers.get("set-cookie") || "",
  };
}
test("API • xoay token, phân quyền, giỏ lưu và hủy COD", async () => {
  const email = randomUUID() + "@example.test";
  const a = await register({
    email,
    password: randomUUID(),
    name: "Test",
  });
  assert.match(a.cookie, /HttpOnly/i);
  assert.equal(a.data.refresh, undefined);
  const cookie = a.cookie.split(";")[0];
  const { access } = (await req("auth/refresh", {}, undefined, cookie)).data;
  assert.equal((await req("auth/refresh", {}, undefined, cookie)).status, 401);
  assert.equal((await req("admin/dashboard", undefined, access)).status, 403);
  const p = (await req("products?limit=1")).data.items[0];
  const v = p.productVariantList.find((v: any) => v.stock > 0),
    items = [{ variantId: v.id, quantity: 1 }];
  await req("cart", { items }, access);
  assert.equal(
    (await req("cart", undefined, access)).data[0].variant.productId,
    p.id,
  );
  const order = {
    email,
    items,
    method: "COD",
    name: "Test",
    phone: "0900000000",
    line: "Hà Nội",
    total: 1,
    code: "NANA10",
  };
  const { data, status } = await req("orders", order, access);
  assert.equal(status, 201);
  assert.ok(data.total > 1);
  assert.equal(
    (await req("orders/" + data.id + "/cancel", {}, access)).status,
    201,
  );
  assert.equal(
    (await req("orders/" + data.id + "/cancel", {}, access)).status,
    400,
  );
  assert.equal(
    (await db.productVariant.findUniqueOrThrow({ where: { id: v.id } })).stock,
    v.stock,
  );
  assert.ok(
    (await req("payments/momo", { orderId: data.id, resultCode: 0 })).status >=
      400,
  );
});
test("Đồng thời đặt vượt kho • chỉ một yêu cầu được nhận", async () => {
  const v = await db.productVariant.findFirstOrThrow({
    where: { stock: { gt: 1, lte: 30 }, product: shopProduct },
  });
  const email = randomUUID() + "@example.test",
    body = {
      email,
      method: "COD",
      name: "Test",
      line: "Hà Nội",
      phone: "0900000000",
      items: [{ variantId: v.id, quantity: v.stock }],
    };
  const a = await register({
    email,
    password: randomUUID(),
    name: "Test",
  });
  const result = await Promise.all([
    req("orders", body, a.data.access),
    req("orders", body, a.data.access),
  ]);
  for (const r of result)
    if (r.status === 201)
      await req("orders/" + r.data.id + "/cancel", {}, a.data.access);
  assert.deepEqual(result.map((r) => r.status).sort(), [201, 400]);
});
test("Đơn lặp, tra cứu, giao hàng, trả hàng và hoàn COD", async () => {
  assert.ok(process.env.DATABASE_URL?.endsWith("/nana_test"));
  const admin = (
    await req("auth/login", {
      email: "admin@nana.test",
      password: process.env.SEED_PASSWORD,
    })
  ).data.access;
  const email = randomUUID() + "@example.test",
    phone = "0900000000";
  const customer = (
    await register({ email, password: randomUUID(), name: "Khách" })
  ).data.access;
  const v = await db.productVariant.findFirstOrThrow({
    where: { stock: { gt: 2 }, product: shopProduct },
  });
  const order = {
    requestKey: randomUUID(),
    email,
    phone,
    method: "COD",
    name: "Khách",
    line: "Hà Nội",
    items: [{ variantId: v.id, quantity: 1 }],
  };
  assert.equal(
    (await req("orders", { ...order, expectedTotal: 1 }, customer)).status,
    400,
  );
  const [a, b] = await Promise.all([
    req("orders", order, customer),
    req("orders", order, customer),
  ]);
  assert.equal(a.status, 201, JSON.stringify(a.data));
  assert.equal(b.status, 201);
  const id = a.data.id;
  assert.equal(b.data.id, id);
  assert.equal(
    (await req("orders", { ...order, line: "Khác" }, customer)).status,
    400,
  );
  assert.equal(
    (await req("orders/lookup", { id, email, phone: "0911111111" })).status,
    404,
  );
  for (const status of ["CONFIRMED", "SHIPPED", "DELIVERED"]) {
    const r = await req(
      "admin/data/order",
      { status, id, tracking: "GH" + id, carrier: "Kiểm thử" },
      admin,
    );
    assert.equal(r.status, 201, JSON.stringify(r.data));
  }
  const looked = (await req("orders/lookup", { id, email, phone })).data;
  assert.equal(looked.shipmentList.status, "DELIVERED");
  assert.equal(looked.paymentList.status, "PAID");
  const ret = (
    await req("orders/" + id + "/return", { reason: "Không vừa" }, customer)
  ).data;
  const approve = (status: string) =>
    req("admin/data/return", { id: ret.id, status, restock: true }, admin);
  assert.equal((await approve("APPROVED")).status, 201);
  assert.equal((await approve("RECEIVED")).status, 201);
  assert.notEqual((await approve("RECEIVED")).status, 201);
  assert.equal(
    (await db.productVariant.findUniqueOrThrow({ where: { id: v.id } })).stock,
    v.stock,
  );
  const payment = await db.payment.findUniqueOrThrow({
    where: { orderId: id },
  });
  const refund = (amount: number) =>
    req("admin/refund/" + payment.id, { amount, receipt: "TEST-" + id }, admin);
  assert.equal((await refund(1)).status, 400);
  assert.equal((await refund(payment.amount)).status, 201);
  assert.equal((await refund(payment.amount)).status, 400);
  assert.equal(
    (await req("orders/lookup", { id, email, phone })).data.paymentList.status,
    "REFUNDED",
  );
});
test("Nhập theo lô phải rollback toàn bộ nếu có dòng lỗi", async () => {
  const admin = (
    await req("auth/login", {
      email: "admin@nana.test",
      password: process.env.SEED_PASSWORD,
    })
  ).data.access;
  const p = await db.product.findFirstOrThrow();
  const name = randomUUID();
  const r = await req(
    "admin/import",
    [
      { ...p, name, id: undefined },
      { ...p, price: -1 },
    ],
    admin,
  );
  assert.equal(r.status, 400);
  assert.equal(await db.product.count({ where: { name } }), 0);
  assert.equal((await req("admin/report", {}, admin)).status, 201);
});
test("Hai tác vụ hết hạn đồng thời chỉ hoàn kho một lần", async () => {
  assert.ok(process.env.DATABASE_URL?.endsWith("/nana_test"));
  const { expirePayments } = await import("../api/operations");
  const v = await db.productVariant.findFirstOrThrow({
    where: { stock: { gt: 2 }, product: shopProduct },
  });
  const data = await req("orders", {
    name: "Kiểm thử",
    method: "COD",
    phone: "0900000000",
    line: "Hà Nội",
    email: "expiry@example.test",
    items: [{ variantId: v.id, quantity: 1 }],
  });
  await db.payment.update({
    where: { orderId: data.data.id },
    data: { method: "VNPay", expiresAt: new Date(0) },
  });
  await Promise.all([expirePayments(), expirePayments()]);
  assert.equal(
    (await db.productVariant.findUniqueOrThrow({ where: { id: v.id } })).stock,
    v.stock,
  );
  assert.equal(
    (await db.order.findUniqueOrThrow({ where: { id: data.data.id } })).status,
    "EXPIRED",
  );
});
test("Quyền ghi theo vai trò và tra cứu thông báo", async () => {
  const root = await req("auth/login", {
    email: "admin@nana.test",
    password: process.env.SEED_PASSWORD,
  });
  const access = root.data.access;
  const initial = (await req("admin/dashboard", undefined, access)).data.matrix
    .Staff;
  const staff = (
    await register({
      email: randomUUID() + "@example.test",
      password: randomUUID(),
      name: "Test Staff",
    })
  ).data.access;
  const user = (await req("users/me", undefined, staff)).data;
  const role = await db.role.findUniqueOrThrow({ where: { name: "Staff" } });
  assert.equal(
    (
      await req(
        "admin/data/userRole",
        { roleId: role.id, userId: user.id },
        access,
      )
    ).status,
    201,
  );
  try {
    assert.equal(
      (await req("admin/permissions", { role: "Staff", keys: [] }, access))
        .status,
      201,
    );
    assert.equal(
      (
        await req(
          "admin/data/order",
          { id: "none", status: "CONFIRMED" },
          staff,
        )
      ).status,
      403,
    );
    assert.equal(
      (await req("admin/permissions", { role: "Admin", keys: [] }, staff))
        .status,
      403,
    );
    assert.equal(
      (await req("users/notifications", undefined, staff)).status,
      200,
    );
  } finally {
    await req("admin/permissions", { role: "Staff", keys: initial }, access);
  }
});
import { readFile } from "node:fs/promises";
import { randomInt } from "node:crypto";
async function register(data: {
  email: string;
  password: string;
  name: string;
}) {
  assert.ok(process.env.DATABASE_URL?.endsWith("/nana_test"));
  const start = await req("auth/register", {
    ...data,
    phone: "09" + randomInt(10000000, 99999999),
  });
  assert.equal(start.data.local, true, JSON.stringify(start.data));
  const challengeId = start.data.challengeId;
  const code = (
    await readFile(".sms-dev/" + challengeId + ".txt", "utf8")
  ).match(/: (\d{6})/)![1];
  return req("auth/register/confirm", { challengeId, code });
}
test("Đăng ký cần OTP, không tạo sớm, không dùng mã hai lần", async () => {
  const email = randomUUID() + "@example.test",
    password = randomUUID();
  const body = {
    email,
    name: "Test OTP",
    password,
    phone: "08" + randomInt(10000000, 99999999),
  };
  const r = await req("auth/register", body);
  assert.equal(r.status, 201);
  assert.equal(r.data.access, undefined);
  assert.equal(r.data.code, undefined);
  assert.equal(await db.user.findUnique({ where: { email } }), null);
  assert.equal((await req("auth/register", body)).status, 429);
  const challengeId = r.data.challengeId,
    code = (await readFile(".sms-dev/" + challengeId + ".txt", "utf8")).match(
      /: (\d{6})/,
    )![1];
  const check = (value: string) =>
    req("auth/register/confirm", { challengeId, code: value });
  assert.equal((await check("000000")).status, 400);
  assert.equal((await check(code)).status, 201);
  assert.equal((await check(code)).status, 400);
  assert.equal(
    (await req("auth/admin-login", { email, password })).status,
    403,
  );
  assert.equal(
    (await db.user.findUniqueOrThrow({ where: { email } })).phoneVerifiedAt,
    null,
  );
});
