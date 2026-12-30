import { test, expect } from "./browser";
test.use({ channel: "chrome" });
test("Trang chủ, danh mục và giỏ hàng trên điện thoại", async ({ page }) => {
  await page.goto("http://127.0.0.1:3000");
  await expect(page.locator(".notice")).toContainText("Miễn phí vận chuyển");
  await expect(page.locator("#shop article")).toHaveCount(8);
  await page.screenshot({ path: "docs/desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "docs/mobile.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.getByRole("button", { name: "Khám phá bộ sưu tập" }).click();
  await page.getByRole("button", { name: "Bộ lọc" }).click();
  await page.getByRole("radio", { name: "Set bộ", exact: true }).check();
  await expect(page.locator("#shop h1")).toHaveText("Set bộ");
  await page
    .locator("article")
    .first()
    .getByRole("button", { name: /^Xem / })
    .click();
  await page.getByText("Thêm vào giỏ", { exact: true }).click();
  await expect(page.getByText("SL 1", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Thanh toán", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Xác nhận đặt hàng" }),
  ).toBeEnabled();
});
test("Mở trang sản phẩm có URL riêng", async ({ page }) => {
  await page.unrouteAll();
  await page.goto("http://127.0.0.1:3000");
  const link = page.locator("#shop article>a").first();
  const name = await link.innerText();
  await link.click();
  await expect(page).toHaveURL(/san-pham\//);
  await expect(page.locator("h1")).toHaveText(name);
  await page.getByText("Chọn màu, kích thước và mua").click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
test("Tìm theo ảnh gốc trên thiết bị", async ({ page }) => {
  await page.goto("http://127.0.0.1:3000");
  await page.getByRole("button", { name: "Tìm kiếm", exact: true }).click();
  await page.locator("input[type=file]").setInputFiles("web/public/p0.webp");
  await expect(
    page.getByRole("dialog").locator("a.mini img").first(),
  ).toHaveAttribute("src", "/p0.webp", { timeout: 15000 });
});
