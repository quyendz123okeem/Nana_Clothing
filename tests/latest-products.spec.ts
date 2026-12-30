import { test, expect } from "@playwright/test";
test.use({ channel: "chrome" });
const home = "http://127.0.0.1:3000/";
for (const width of [1440, 390]) {
  test(
    "Trang chủ lấy mẫu mới theo danh mục " + width,
    async ({ page, request }) => {
      await page.setViewportSize({ width, height: 920 });
      const response = await request.get(home + "api/latest-products");
      expect(response.ok()).toBeTruthy();
      const { items, covers } = await response.json();
      await page.goto(home);
      const cards = page.locator("#shop article > a");
      await expect(cards).toHaveCount(items.length);
      expect(new Set(items.map((p: any) => p.id)).size).toBe(items.length);
      for (const [index, item] of items.entries()) {
        await expect(cards.nth(index)).toHaveAttribute(
          "href",
          "/san-pham/" + item.id,
        );
        expect(item.deleted).toBe(false);
      }
      for (const [group, url] of Object.entries(covers)) {
        const button = page
          .locator(".categories button")
          .filter({ hasText: group });
        const list = await (
          await request.get(home + "api/products", {
            params: { category: group, limit: 8, sort: "new" },
          })
        ).json();
        const available = list.items.filter(
          (p: any) => p.productImageList.length,
        );
        if (!available.length) {
          await expect(button).toContainText("Chưa có sản phẩm");
          await expect(button.locator("img")).toHaveCount(0);
          continue;
        }
        expect(available.map((p: any) => p.productImageList[0].url)).toContain(
          url,
        );
        expect(items.filter((p: any) => p.category.name === group)[0]?.id).toBe(
          available[0].id,
        );
        await expect(button.locator("img")).toHaveAttribute("src", String(url));
        expect(
          (await request.head(new URL(String(url), home).href)).ok(),
        ).toBeTruthy();
      }
      await page
        .locator(".chips")
        .getByText("Váy Đầm", { exact: true })
        .click();
      await expect(cards.first()).toHaveAttribute("href", /^\/san-pham\/V/);
      await page.locator(".chips").getByText("Tất cả", { exact: true }).click();
      await expect(cards.first()).toHaveAttribute(
        "href",
        "/san-pham/" + items[0].id,
      );
    },
  );
}
