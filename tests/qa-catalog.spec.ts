import { test, expect } from "@playwright/test";
import "dotenv/config";
test.use({ channel: "chrome" });
const root = "http://127.0.0.1:3000",
  preview = "http://localhost:3200";
test.setTimeout(95000);
test("API: mã, tiếng Việt, ngân sách, vật liệu và phân trang", async ({
  request,
}) => {
  const search = async (q: string, params = {}) => {
    const r = await request.get(root + "/api/products", {
      params: { q, ...params },
    });
    expect(r.ok()).toBeTruthy();
    expect(r.headers()["cache-control"]).toContain("no-store");
    return r.json();
  };
  for (const q of ["AD024", "ad024", "S034", "v160", "Áo dài cách tân AD024"]) {
    const r = await search(q);
    expect(r.total).toBe(1);
    expect(r.items[0].id).toBe(q.toUpperCase().slice(-5).trim());
  }
  expect((await search("zzzzkhongcomau123")).total).toBe(0);
  const a = await search("áo dài", { limit: 60, sort: "low" }),
    b = await search("ao dai", { limit: 60, sort: "low" });
  expect(a.total).toBeGreaterThan(2);
  expect(a.items).toEqual(b.items);
  expect(
    (
      await search("ao dai", {
        limit: 2,
        page: 2,
        sort: "low",
        category: "Áo dài",
      })
    ).items,
  ).toEqual(a.items.slice(2, 4));
  expect((await search("AD024", { category: "Váy Đầm" })).total).toBe(0);
  expect((await search("AD024", { max: 10000 })).total).toBe(0);
  const opts = await (await request.get(root + "/api/options")).json();
  const fabrics = opts.materials.map((v: any) => v.material.toLowerCase());
  expect(new Set(fabrics).size).toBe(fabrics.length);
  expect(
    (await search("", { material: "Chéo nhật" })).items.length,
  ).toBeGreaterThan(0);
});
test("Trợ lý giữ mã V160, không lấy số đo từ mã hàng", async ({ request }) => {
  let session: string | undefined;
  async function ask(message: string) {
    const r = await request.post(root + "/api/ai/chat", {
      data: { message, session },
    });
    expect(r.ok()).toBeTruthy();
    const data = await r.json();
    session = data.session;
    return data.reply;
  }
  const first = await ask("Tư vấn size Váy V160 cho tôi");
  expect(first).toMatch(/V160.*vòng ngực.*vòng eo/);
  expect(first).not.toContain("60 cm");
  expect(await ask("ngực 85")).toContain("85 cm");
  expect(await ask("eo 67")).toMatch(/size S.*V160/);
});
for (const width of [360, 390, 768, 1024, 1440])
  test("Cửa hàng và chi tiết tại " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const check = async () =>
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    await page.goto(root + "/?shop=1&q=ad024");
    await expect(page.locator(".catalogResults article")).toHaveCount(1);
    await check();
    await page.locator(".catalogResults article a").first().click();
    await expect(page.locator(".productInfo h1")).toContainText("AD024");
    await page.locator(".thumbStrip button").nth(1).click();
    await expect(page.locator(".thumbStrip button").nth(1)).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.locator(".sizeTable summary").click();
    await expect(page.locator(".sizeTable")).toContainText("2XL");
    await check();
    await page.screenshot({ path: test.info().outputPath("detail.png") });
    await page
      .getByRole("button", { name: "Tư vấn size", exact: true })
      .click();
    await expect(page.getByPlaceholder("Bạn đang tìm gì?")).toHaveValue(
      /AD024/,
    );
  });
test("Chuyển nhanh danh mục không hiện dữ liệu cũ", async ({ page }) => {
  await page.route("**/api/products?*", async (r) => {
    if (r.request().url().includes("category="))
      await new Promise((resolve) => setTimeout(resolve, 1100));
    await r.continue();
  });
  await page.goto(root + "/?shop=1");
  await expect(page.locator(".catalogResults article").first()).toBeVisible();
  await page
    .locator("header nav")
    .getByText("Măng Tô", { exact: true })
    .click();
  await expect(page.locator(".sortbar")).toContainText("Đang tải");
  await expect(page.locator(".catalogResults article")).toHaveCount(0);
  await page.locator("header nav").getByText("Sale", { exact: true }).click();
  await expect(page.locator(".emptyCatalog")).toContainText("giảm giá");
  await page.waitForTimeout(1200);
  await expect(page.locator(".sortbar")).toContainText("0 sản phẩm");
  await page.goto(root + "/?shop=1&q=zzzzkhongcomau123");
  await expect(page.locator(".emptyCatalog")).toContainText(
    "zzzzkhongcomau123",
  );
});
test("Kho thử: SKU, giỏ, phí ship, mã giảm giá, COD và phân quyền", async ({
  page,
  request,
}) => {
  const api = "http://127.0.0.1:4200/api/";
  expect((await (await request.get(api + "options")).json()).preview).toBe(
    true,
  );
  const sku = "V160-DEN-M";
  async function product() {
    const r = await (
      await request.get(api + "products", { params: { q: sku } })
    ).json();
    expect(r.total).toBe(1);
    return r.items[0];
  }
  const p = await product(),
    v = p.productVariantList.find((x: any) => x.sku === sku);
  const data = {
    email: "customer@nana.test",
    password: process.env.SEED_PASSWORD,
  };
  const login = await (
    await request.post(api + "auth/login", {
      data,
      headers: { "x-store": "1" },
    })
  ).json();
  expect(login.access).toBeTruthy();
  const headers = { Authorization: "Bearer " + login.access, "x-store": "1" };
  expect(
    (await request.get(api + "admin/dashboard", { headers })).status(),
  ).toBe(403);
  expect(
    (
      await request.post(api + "cart", {
        headers,
        data: { items: [{ variantId: v.id, quantity: v.stock + 1 }] },
      })
    ).status(),
  ).toBe(400);
  const free = await request.post(api + "coupons/quote", {
    data: { items: [{ variantId: v.id, quantity: 2 }] },
  });
  expect(await free.json()).toMatchObject({ shipping: 0, total: 830000 });
  const items = [{ variantId: v.id, quantity: 1 }];
  const order = {
    items,
    email: "qa@example.test",
    name: "Thử nghiệm",
    line: "Hà Nội",
    phone: "0900000000",
    method: "COD",
  };
  expect(
    (
      await request.post(api + "orders", {
        data: { ...order, expectedTotal: 1 },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post(api + "orders", {
        data: { ...order, expectedLines: [{ ...items[0], price: 1 }] },
      })
    ).status(),
  ).toBe(400);
  await page.goto(preview + "/san-pham/V160", { timeout: 75000 });
  await expect(page.locator(".qaFlag")).toBeVisible({ timeout: 20000 });
  const add = page.getByText("Thêm vào giỏ", { exact: true });
  await page.locator("#variant").selectOption(v.id);
  await add.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("+", { exact: true }).click();
  await expect(dialog).toContainText("SL 2");
  await dialog.getByText("−", { exact: true }).click();
  await dialog.getByRole("button", { name: "Xóa", exact: true }).click();
  await expect(dialog).toContainText("đang trống");
  await page.keyboard.press("Escape");
  await add.click();
  await dialog.getByRole("button", { name: "Thanh toán", exact: true }).click();
  await expect(dialog).toContainText("Giao hàng 30.000");
  await dialog.getByText("Xác nhận đặt hàng").click();
  expect(
    await dialog
      .locator("input[name=name]")
      .evaluate((el: HTMLInputElement) => el.validationMessage),
  ).toContain("Vui lòng");
  await dialog.getByPlaceholder("Mã giảm giá").fill("QA10");
  await dialog.getByText("Tính lại", { exact: true }).click();
  await expect(dialog).toContainText("Giảm 41.500");
  await expect(dialog).toContainText("Tổng 403.500");
  for (const key of ["name", "email", "line", "phone"] as const)
    await dialog.locator('[name="' + key + '"]').fill(order[key]);
  await dialog.getByText("Xác nhận đặt hàng").click();
  await expect(dialog).toContainText("Đã nhận đơn");
  expect(
    (await product()).productVariantList.find((x: any) => x.sku === sku).stock,
  ).toBe(v.stock - 1);
});
test("Lịch sử đơn không hiện 0 trong khi chờ", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const u = new URL(route.request().url());
    u.port = "4100";
    const response = await route.fetch({ url: u.href });
    if (u.pathname === "/api/orders")
      await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.fulfill({ response });
  });
  await page.goto(root);
  await page.getByRole("button", { name: "Tài khoản", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("Email").fill("customer@nana.test");
  await dialog.locator("input[type=password]").fill(process.env.SEED_PASSWORD!);
  await dialog.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(dialog).toContainText("Đang tải đơn hàng");
  await expect(dialog).not.toContainText("Đơn hàng (0)");
  await expect(dialog).toContainText(/Đơn hàng \([1-9][0-9]*\)/);
  await page.unrouteAll({ behavior: "wait" });
});
