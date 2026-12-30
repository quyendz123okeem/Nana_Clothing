import { test, expect } from "@playwright/test";
import { existsSync } from "node:fs";
// This smoke test uses the live local catalog instead of the isolated test database.
test.skip(
  process.env.NANA_LIVE_CHAT !== "1",
  "Set NANA_LIVE_CHAT=1 to test the running storefront",
);
if (existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe"))
  test.use({ channel: "chrome" });

test("Khách hỏi size sau khi tìm áo dài giá thấp hơn", async ({ page }) => {
  test.setTimeout(90000);
  await page.goto("http://127.0.0.1:3000/");
  await page
    .getByRole("button", { name: "Trợ lý thời trang", exact: true })
    .click();
  const box = page.getByPlaceholder("Bạn đang tìm gì?");
  const replies = page.locator(".bubble.assistant");
  async function ask(message: string, expected: RegExp) {
    const n = await replies.count();
    await box.fill(message);
    await page.getByRole("button", { name: "Gửi", exact: true }).click();
    await expect(replies).toHaveCount(n + 1, { timeout: 12000 });
    await expect(replies.last()).toContainText(expected);
  }
  await ask("Áo dài dưới 700k", /AD\d{3}/);
  await ask("Có mẫu nào rẻ hơn không?", /rẻ hơn|dưới/);
  await ask(
    "Tư vấn size Áo dài cách tân AD001 cho tôi tôi nặng 48kg cao 1m52",
    /1m52.*48 kg.*AD001/,
  );
  await ask("Dạ mình chưa rõ ạ", /AD001.*thường mặc/);
  await expect(replies.last().locator(".mini")).toHaveCount(0);
  await expect(
    page.getByText("Hướng dẫn cách đo", { exact: true }),
  ).toBeVisible();
  await ask("Thường mặc M", /size M/);
  await ask("ngực 85", /Vòng eo/);
  await ask("eo 67", /size S.*AD001/);
  await ask("AD001 còn size nào", /chưa xác nhận|còn |không có sẵn/);
  await ask("giá bn vậy shop", /AD001.*₫/);
  await page.getByText("Bắt đầu tư vấn mới", { exact: true }).click();
  await expect(replies).toHaveCount(0);
  await ask("Váy đi tiệc dưới 500k", /V\d{3}/);
  const second = (await replies.last().innerText()).match(/V\d{3}/g)?.[1];
  expect(second).toBeTruthy();
  await ask("mẫu thứ hai giá nhiêu", new RegExp(second!));
  await ask("vải gì vậy", new RegExp(second!));
});

test("Tư vấn theo tài liệu của shop trên điện thoại", async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto("http://127.0.0.1:3000/");
  await page
    .getByRole("button", { name: "Trợ lý thời trang", exact: true })
    .click();
  const box = page.getByPlaceholder("Bạn đang tìm gì?");
  const replies = page.locator(".bubble.assistant");
  const ask = async (message: string, expected: RegExp) => {
    const n = await replies.count();
    await box.fill(message);
    await page.getByRole("button", { name: "Gửi", exact: true }).click();
    await expect(replies).toHaveCount(n + 1, { timeout: 12000 });
    await expect(replies.last()).toContainText(expected);
    expect(
      await replies
        .last()
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
  };
  await ask("V160 chị nặng 48kg", /cao bao nhiêu/);
  await ask("1m65", /size S.*V160/);
  await ask("chị cao 1m52 cơ", /size M.*V160/);
  await ask("1m65 nặng 52kg", /chưa có cỡ khớp/);
  await ask("Xem bảng size", /1m61.*2XL/);
  await ask("địa chỉ shop", /Hà Đông.*0348822282/);
  await ask("kiểm tra hàng trước khi thanh toán được không", /bưu tá.*30.000/);
  await ask("ship bao nhiêu tiền", /699.000.*30.000/);
  await ask("shop có voucher không", /nhập ở bước thanh toán/);
  await ask("AD024 dùng vải gì", /AD024.*[Gg]ấm/);
});
