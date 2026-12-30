import { test, expect } from "./browser";
import "dotenv/config";
import { randomInt, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
test.use({ channel: "chrome", viewport: { width: 970, height: 800 } });
test("Truy cập trực tiếp /admin, đăng nhập và đăng xuất", async ({ page }) => {
  await page.goto("http://127.0.0.1:3000/admin");
  await expect(
    page.getByRole("heading", { name: "Đăng nhập quản trị" }),
  ).toBeVisible();
  await expect(page.getByText("Unauthorized")).toHaveCount(0);
  await page.screenshot({ path: "docs/admin-login.png" });
  await page.getByPlaceholder("Email").fill("admin@nana.test");
  await page.getByPlaceholder("Mật khẩu").fill(process.env.SEED_PASSWORD!);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page.locator(".metrics")).toBeVisible();
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(
    page.getByRole("heading", { name: "Đăng nhập quản trị" }),
  ).toBeVisible();
});
test("Đăng ký qua OTP thử nghiệm và chặn quyền quản trị của khách", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:3000");
  const first = page.locator("#shop article").first();
  await first.getByRole("button", { name: "Yêu thích" }).click();
  await first.getByRole("button", { name: /^Xem / }).click();
  await page.getByText("Thêm vào giỏ", { exact: true }).click();
  await page.getByRole("button", { name: "Đóng" }).click();
  await page.getByRole("button", { name: "Tài khoản" }).click();
  await page.getByRole("button", { name: "Đăng ký" }).click();
  await page.getByPlaceholder("Họ tên").fill("Khách OTP");
  await page.getByPlaceholder("Email").fill(randomUUID() + "@example.test");
  await page
    .getByPlaceholder("Số điện thoại nhận mã")
    .fill("09" + randomInt(10000000, 99999999));
  await page.getByPlaceholder(/Mật khẩu/).fill(randomUUID());
  await page.getByRole("button", { name: "Nhận mã xác nhận" }).click();
  const file = await page.locator(".otpInfo code").innerText();
  expect(file).toMatch(/^\.sms-dev\/[a-z0-9]+\.txt$/);
  const code = (await readFile(file, "utf8")).match(/: (\d{6})/)![1];
  await page.getByPlaceholder("Mã xác nhận").fill(code);
  await page.getByRole("button", { name: "Xác nhận đăng ký" }).click();
  await expect(page.getByRole("heading", { name: "Khách OTP" })).toBeVisible();
  await page.reload();
  await expect(page.locator(".bag b")).toHaveText("1");
  await expect(
    first.getByRole("button", { name: "Yêu thích" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.goto("http://127.0.0.1:3000/admin");
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "không có quyền quản trị",
  );
  await expect(page.locator(".metrics")).toHaveCount(0);
});
