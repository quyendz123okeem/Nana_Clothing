import "dotenv/config";
import { test, expect } from "./browser";
test.use({ channel: "chrome" });
test("Quản trị mở được báo cáo và danh sách sản phẩm", async ({ page }) => {
  await page.goto("http://127.0.0.1:3000");
  await page.getByRole("button", { name: "Tài khoản" }).click();
  await page.getByPlaceholder("Email").fill("admin@nana.test");
  await page.getByPlaceholder(/Mật khẩu/).fill(process.env.SEED_PASSWORD!);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.getByText("Quản trị cửa hàng").click();
  await expect(page.locator(".metrics").getByText(/^Doanh thu/)).toContainText(
    "₫",
  );
  await page.getByRole("button", { name: "Sản phẩm", exact: true }).click();
  await page.getByRole("button", { name: "Tất cả", exact: true }).click();
  await expect(page.getByText("AI & lập chỉ mục").first()).toBeVisible();
});
test("Đọc báo cáo, xuất rồi nhập lại Excel", async ({ page }) => {
  await page.goto("http://127.0.0.1:3000");
  await page.getByRole("button", { name: "Tài khoản" }).click();
  await page.getByPlaceholder("Email").fill("admin@nana.test");
  await page.getByPlaceholder(/Mật khẩu/).fill(process.env.SEED_PASSWORD!);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.getByText("Quản trị cửa hàng").click();
  await page.getByText(/Phân tích 30 ngày/).click();
  await expect(page.getByRole("status")).toContainText("Đã thu");
  await page.getByRole("button", { name: "Sản phẩm", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByText("Xuất Excel toàn bộ").click();
  const file = await download;
  const path = await file.path();
  const { readFile } = await import("node:fs/promises");
  await page.locator("input[type=file]").setInputFiles({
    name: "test.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: await readFile(path),
  });
  await expect(page.getByRole("status")).toContainText("Đã nhập 36 dòng", {
    timeout: 20000,
  });
});
