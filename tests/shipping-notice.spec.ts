import { test, expect } from "@playwright/test";

test.use({ channel: "chrome" });

for (const width of [1440, 390]) {
  test("Thanh vận chuyển dưới menu ở " + width + "px", async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const query of ["", "?shop=1&sort=new&page=1"]) {
      await page.goto("http://127.0.0.1:3000/" + query);
      const notice = page.locator("header + .notice");
      await expect(notice).toContainText("Miễn phí vận chuyển");
      const header = (await page.locator("header").boundingBox())!;
      const bar = (await notice.boundingBox())!;
      const main = (await page.locator("main.store").boundingBox())!;
      expect(header.y).toBe(0);
      expect(bar.y).toBeCloseTo(header.height);
      expect(main.y).toBeCloseTo(bar.y + bar.height);
      expect(bar.width).toBe(width);
    }
  });
}
