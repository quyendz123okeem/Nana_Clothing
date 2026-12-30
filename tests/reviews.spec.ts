import "./env.cjs";
import { test, expect } from "./browser";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
test.use({ channel: "chrome", viewport: { width: 390, height: 844 } });
test("Chỉ chủ đơn đã giao được đánh giá đúng sản phẩm một lần", async ({
  page,
  request,
}) => {
  test.setTimeout(55000);
  expect(new URL(process.env.DATABASE_URL!).pathname).toBe("/nana_test");
  const db = new PrismaClient(),
    home = "http://127.0.0.1:3000/",
    base = "http://127.0.0.1:4100/api/";
  const id = "Review" + randomUUID().slice(0, 9),
    email = "customer@nana.test",
    password = process.env.SEED_PASSWORD!;
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const product = await db.product.create({
    data: {
      id,
      name: id,
      price: 399000,
      description: id,
      material: "Lụa",
      category: {
        connectOrCreate: {
          where: { name: "Set bộ" },
          create: { name: "Set bộ" },
        },
      },
      brand: { connect: { id: (await db.brand.findFirstOrThrow()).id } },
      productImageList: { create: { url: "/products/S013.webp" } },
      productVariantList: {
        create: {
          sku: id,
          stock: 3,
          color: { connect: { name: "Đen" } },
          size: { connect: { name: "M" } },
        },
      },
    },
    include: { productVariantList: true },
  });
  const post = (path: string, data: object, token?: string) =>
    request.post(base + path, {
      data,
      headers: {
        "x-store": "1",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
    });
  try {
    const login = async (email: string) =>
      (await (await post("auth/login", { email, password })).json()).access;
    const buyer = await login(email),
      other = await login("admin@nana.test");
    expect(!!buyer && !!other).toBeTruthy();
    const review = { productId: id, rating: 4, body: "Vải mềm, mặc vừa." };
    expect((await post("reviews", review)).status()).toBe(401);
    expect((await post("reviews", review, buyer)).status()).toBe(400);
    const order = await post(
      "orders",
      {
        email,
        phone: "0900000000",
        name: "Test",
        line: "Hà Nội",
        method: "COD",
        items: [{ variantId: product.productVariantList[0].id, quantity: 1 }],
      },
      buyer,
    );
    expect(order.status()).toBe(201);
    const orderId = (await order.json()).id;
    expect((await post("reviews", review, buyer)).status()).toBe(400);
    await page.goto(home + "?product=" + id);
    const box = page.locator(".customerReviews");
    await expect(box).toContainText("Đăng nhập bằng tài khoản");
    await page.getByRole("button", { name: "Đóng", exact: true }).click();
    await page.getByRole("button", { name: "Tài khoản", exact: true }).click();
    await page.locator("input[name=email]").fill(email);
    await page.locator("input[name=password]").fill(password);
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await expect(page.getByText(email, { exact: true }).first()).toBeVisible();
    await page.reload();
    await expect(box).toContainText("Chỉ khách đã mua");
    await expect(box.getByText("Viết đánh giá")).toHaveCount(0);
    for (const status of ["CONFIRMED", "SHIPPED", "DELIVERED"]) {
      expect(
        (
          await post(
            "admin/data/order",
            { id: orderId, status, carrier: "Test", tracking: orderId },
            other,
          )
        ).status(),
      ).toBe(201);
      if (status !== "DELIVERED")
        expect((await post("reviews", review, buyer)).status()).toBe(400);
    }
    expect((await post("reviews", review, other)).status()).toBe(400);
    expect(
      (
        await post("reviews", { ...review, productId: id + "other" }, buyer)
      ).status(),
    ).toBe(400);
    expect(
      (await post("reviews", { ...review, rating: 6 }, buyer)).status(),
    ).toBe(400);
    expect(
      (await post("reviews", { ...review, body: "   " }, buyer)).status(),
    ).toBe(400);
    await page.reload();
    await box.getByText("Viết đánh giá").click({ timeout: 6500 });
    await box.getByRole("button", { name: "4 sao" }).click();
    await box.getByLabel("Nhận xét sản phẩm").fill(review.body);
    await box.getByText("Gửi đánh giá").click();
    await expect(box).toContainText("Bạn đã đánh giá");
    await expect(box).toContainText(review.body);
    await expect(box).toContainText("4,0/5");
    expect((await post("reviews", review, buyer)).status()).toBe(409);
    await page.getByRole("button", { name: "Đóng", exact: true }).click();
    await page.getByRole("button", { name: "Tài khoản", exact: true }).click();
    const section = page
      .locator("details")
      .filter({ hasText: "#" + orderId })
      .first();
    await section.locator("summary").first().click();
    await expect(section).toContainText("Đã đánh giá · 4/5");
    await expect(section.getByText("Viết đánh giá")).toHaveCount(0);
    expect(
      await db.review.count({ where: { productId: id, userId: user.id } }),
    ).toBe(1);
  } finally {
    await db.product.update({ where: { id }, data: { deleted: true } });
    await db.$disconnect();
  }
});
