import { test, expect } from "@playwright/test";
const home = "http://127.0.0.1:3000/";
const categories = ["Set bộ", "Áo dài", "Măng Tô", "Váy Đầm"];
test.use({ channel: "chrome" });
for (const width of [390, 960, 1440]) {
  test("Danh mục cửa hàng " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(home);
    await expect(page.locator("#shop article").first()).toBeVisible();
    await expect(page.locator(".chips button")).toHaveText([
      "Tất cả",
      ...categories,
    ]);
    await expect(page.getByText(/^(Nam|Nữ|Unisex|Phụ kiện)$/)).toHaveCount(0);
    await page.goto(home + "?shop=1&category=Nam&page=4");
    await expect(page).toHaveURL(home + "?shop=1");
    await expect(page.locator(".facets input[name=category]")).toHaveCount(6);
    await expect(page.getByText(/^(Nam|Nữ|Unisex|Phụ kiện)$/)).toHaveCount(0);
  });
}
test("Tìm kiếm không trả hàng nữ khi hỏi đồ nam", async ({ request }) => {
  for (const q of ["áo nam", "đồ Unisex", "áo dài cho nam"]) {
    const r = await request.get(home + "api/products", { params: { q } });
    expect(r.ok()).toBeTruthy();
    expect((await r.json()).items).toEqual([]);
  }
});
