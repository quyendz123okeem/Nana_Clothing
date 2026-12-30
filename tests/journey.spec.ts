import { test, expect } from "./browser";
test.use({ channel: "chrome", viewport: { width: 390, height: 844 } });
test("Giữ bộ lọc qua tải lại và quay về", async ({ page }) => {
  await page.goto("http://127.0.0.1:3000");
  await page.getByRole("button", { name: "Khám phá bộ sưu tập" }).click();
  await page.getByRole("button", { name: "Bộ lọc" }).click();
  await page.getByRole("radio", { name: "Set bộ", exact: true }).check();
  await expect(page).toHaveURL(/category=Set\+b%E1%BB%99/);
  await page.reload();
  await expect(page.locator("#shop h1")).toHaveText("Set bộ");
  await page.goBack();
  await expect(page.locator("#shop h1")).toHaveText("Tất cả sản phẩm");
});
test("Tư vấn cỡ và mua hàng từ trò chuyện", async ({ page }) => {
  await page.goto("http://127.0.0.1:3000");
  await expect(page.locator("#shop article")).toHaveCount(8);
  await page.getByRole("button", { name: "Trợ lý thời trang" }).click();
  const drawer = page.getByRole("dialog");
  await drawer
    .getByPlaceholder("Bạn đang tìm gì?")
    .fill("Áo thun đen dưới 300k, ngực 88 eo 70");
  await drawer.getByRole("button", { name: "Gửi", exact: true }).click();
  await expect(drawer.locator(".assistant")).toContainText("size M");
  await drawer.locator(".mini").first().click();
  await expect(drawer.locator("select option:checked")).toContainText(
    "Đen / M",
  );
  await drawer.locator(".returnChat").click();
  await drawer.locator(".mini").first().click();
  await drawer.getByText("Thêm vào giỏ", { exact: true }).click();
  await expect(drawer.locator("progress")).toBeVisible();
  await drawer.getByText("Thanh toán", { exact: true }).click();
  await expect(drawer.locator(".orderPreview")).toContainText("Đen · M");
  await drawer.getByPlaceholder("Mã giảm giá").fill("KHONGHOPLE");
  await drawer.getByRole("button", { name: "Tính lại", exact: true }).click();
  await drawer.getByText("Bỏ mã giảm giá").click();
  await expect(drawer.getByText("Xác nhận đặt hàng")).toBeEnabled();
  expect(await drawer.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});

