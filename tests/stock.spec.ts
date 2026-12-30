import "./env.cjs";
import { test, expect } from "./browser";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
test.use({ channel: "chrome", viewport: { width: 960, height: 900 } });
test("Nhập màu, size, kiểm tra tồn và đặt COD", async ({ page }) => {
  test.setTimeout(55000);
  expect(new URL(process.env.DATABASE_URL!).pathname).toBe("/nana_test");
  const db = new PrismaClient();
  const id = "Kho" + randomUUID().slice(0, 8);
  const name = "Set bộ " + id;
  const product = await db.product.create({
    data: {
      id,
      name,
      price: 399000,
      description: name,
      material: "Lụa",
      category: {
        connectOrCreate: {
          where: { name: "Set bộ" },
          create: { name: "Set bộ" },
        },
      },
      brand: { connect: { id: (await db.brand.findFirstOrThrow()).id } },
      productImageList: { create: { url: "/products/S013.webp" } },
    },
  });
  try {
    const home = "http://127.0.0.1:3000/";
    await page.goto(home + "admin");
    await page.locator("input[name=email]").fill("admin@nana.test");
    await page.locator("input[name=password]").fill(process.env.SEED_PASSWORD!);
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await page.getByRole("button", { name: "Sản phẩm", exact: true }).click();
    const row = page.locator(".productTable tr").filter({ hasText: name });
    await row.locator(".stockLink").click({ timeout: 8000 });
    const dialog = page.getByRole("dialog");
    const color = "Hồng phấn";
    for (const c of [color, "Đen"]) {
      await dialog.getByLabel("Tên màu").fill(c);
      await dialog.getByText("Thêm màu", { exact: true }).click();
    }
    await dialog.getByLabel(color + " S", { exact: true }).fill("0");
    await dialog.getByLabel(color + " M", { exact: true }).fill("3");
    await dialog.getByLabel("Đen 2XL", { exact: true }).fill("2");
    await expect(dialog).toContainText("Tổng tồn · 5");
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth),
    ).toBeTruthy();
    await dialog.getByText("Lưu tồn kho").click();
    await expect(row).toContainText("Tồn kho: 5");
    const list = () =>
      db.productVariant.findMany({
        where: { productId: product.id },
        include: { size: true, color: true },
      });
    const before = await list();
    expect(before).toHaveLength(3);
    const medium = before.find((v) => v.size.name === "M")!;
    await row.locator(".stockLink").click();
    await dialog.getByLabel("Đen 2XL", { exact: true }).fill("4");
    await dialog.getByText("Lưu tồn kho").click();
    await expect(row).toContainText("Tồn kho: 7");
    await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
    await expect(page.locator("input[name=password]")).toBeVisible();
    await page.goto(home + "?product=" + id);
    const option = page.locator("option").filter({ hasText: "Hồng phấn / S" });
    await expect(option).toBeDisabled();
    await page
      .locator("dialog select, [role=dialog] select")
      .first()
      .selectOption(medium.id);
    await page.getByText("Mua ngay", { exact: true }).click();
    await page.locator("input[name=name]").fill("Khách kiểm thử");
    await page.locator("input[name=email]").fill("kho@example.test");
    await page.locator("input[name=phone]").fill("0900000000");
    await page.locator("input[name=line]").fill("Hà Nội");
    await page.locator("select[name=method]").selectOption("COD");
    await page.getByText("Xác nhận đặt hàng", { exact: true }).click();
    await expect(page.getByText("Sao chép mã đơn")).toBeVisible();
    const after = await list();
    expect(after.find((v) => v.id === medium.id)?.stock).toBe(2);
    expect(after.find((v) => v.size.name === "2XL")?.stock).toBe(4);
    expect(
      await db.inventoryTransaction.count({
        where: { variantId: medium.id, delta: -1 },
      }),
    ).toBe(1);
    // A sale changed M while another editor still had the old stock sheet.
    const api = "http://127.0.0.1:4100/api/";
    const headers = { "x-store": "1" };
    const login = await page.request.post(api + "auth/admin-login", {
      headers,
      data: { email: "admin@nana.test", password: process.env.SEED_PASSWORD },
    });
    expect(login.ok()).toBeTruthy();
    const auth = {
      ...headers,
      Authorization: "Bearer " + (await login.json()).access,
    };
    const stale = await page.request.post(api + "admin/stock", {
      headers: auth,
      data: {
        productId: id,
        changes: [
          { color: "Đen", size: "L", stock: 5, updatedAt: null },
          {
            color,
            size: "M",
            stock: 9,
            updatedAt: medium.updatedAt.toISOString(),
          },
        ],
      },
    });
    expect(stale.status()).toBe(400);
    expect((await stale.json()).message).toContain("Tồn kho đã thay đổi");
    expect(await list()).toHaveLength(3);
    expect((await list()).find((v) => v.id === medium.id)?.stock).toBe(2);
    const invalid = await page.request.post(api + "admin/stock", {
      headers: auth,
      data: {
        productId: id,
        changes: [{ color, size: "XL", stock: -1, updatedAt: null }],
      },
    });
    expect(invalid.status()).toBe(400);
  } finally {
    await db.product.update({ where: { id }, data: { deleted: true } });
    await db.$disconnect();
  }
});
