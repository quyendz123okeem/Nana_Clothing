import { test, expect } from "./browser";
test.use({ channel: "chrome" });
test("Khách mua COD", async ({ page }) => {
  await page.goto("http://127.0.0.1:3000");
  await expect(page.locator("article").first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Khám phá bộ sưu tập" }),
  ).toBeVisible();
  await expect(page.locator(".notice")).toContainText("Miễn phí vận chuyển");
  await page.screenshot({ path: "docs/desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "docs/mobile.png" });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page
    .locator("article")
    .first()
    .getByRole("button", { name: /^Xem / })
    .click();
  await page.getByText("Thêm vào giỏ", { exact: true }).click();
  await page.getByRole("button", { name: "Thanh toán", exact: true }).click();
  await page.getByPlaceholder("Họ tên").fill("Khách kiểm thử");
  await page.getByPlaceholder("Email").fill("e2e@example.test");
  await page.getByPlaceholder("Số điện thoại").fill("0900000000");
  await page.getByPlaceholder("Địa chỉ giao hàng đầy đủ").fill("Hà Nội");
  await page.getByPlaceholder("Mã giảm giá").fill("NANA10");
  await page.getByRole("button", { name: "Tính lại", exact: true }).click();
  await page.getByText("Xác nhận đặt hàng").click();
  await expect(
    page.getByRole("heading", { name: "Đã nhận đơn" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Tra cứu đơn hàng", exact: true })
    .click();
  await expect(page.getByPlaceholder("Email đặt hàng")).toHaveValue(
    "e2e@example.test",
  );
  await page.getByRole("button", { name: "Tra cứu", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Chờ xác nhận");
});

