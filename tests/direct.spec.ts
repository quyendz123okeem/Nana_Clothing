import { test, expect } from "./browser";
test.use({ channel: "chrome" });
test("Tìm theo ngân sách, mua ngay giữ giỏ", async ({ page }) => {
  await page.goto("http://127.0.0.1:3000");
  await page.getByPlaceholder("Tìm sản phẩm").fill("Áo thun đen dưới 300k");
  await page.getByPlaceholder("Tìm sản phẩm").press("Enter");
  const item = page.getByRole("button", { name: /^Xem Áo thun đen/ }).first();
  await item.click();
  await page.getByText("Thêm vào giỏ", { exact: true }).click();
  await page.getByRole("button", { name: "Đóng" }).click();
  await item.click();
  await page.getByRole("button", { name: "Mua ngay" }).click();
  await expect(
    page.getByRole("button", { name: "Xác nhận đặt hàng" }),
  ).toBeEnabled();
  await page.getByText("Về giỏ hàng").click();
  await expect(page.getByText("SL 1", { exact: true })).toBeVisible();
});
