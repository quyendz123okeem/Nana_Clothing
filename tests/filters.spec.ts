import { test, expect } from "@playwright/test";
test.use({ channel: "chrome" });
for (const [width, cols] of [
  [1440, 8],
  [1024, 4],
  [820, 4],
  [390, 2],
  [320, 2],
]) {
  test("Bộ lọc ngang " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 940 });
    const url = "http://127.0.0.1:3000/?shop=1";
    await page.goto(url);
    const panel = page.locator("#catalog-filters");
    const results = page.locator(".catalogResults");
    await expect(results.locator("article").first()).toBeVisible();
    if (width <= 980)
      await page.getByRole("button", { name: "Bộ lọc", exact: true }).click();
    await expect(panel).toBeVisible();
    const layout = await panel
      .locator(".facetFields > *")
      .evaluateAll((fields) =>
        fields.map((f) => f.getBoundingClientRect().left),
      );
    expect(new Set(layout).size).toBe(cols);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    const filterBox = (await panel.boundingBox())!;
    const resultsBox = (await results.boundingBox())!;
    expect(filterBox.y + filterBox.height).toBeLessThanOrEqual(
      resultsBox.y + 1,
    );
    expect(Math.abs(filterBox.width - resultsBox.width)).toBeLessThan(2);
    if (width === 1440 || width === 390)
      await page.screenshot({
        path: info.outputPath("filters.png"),
        clip: { x: 0, y: 0, width, height: width === 390 ? 840 : 630 },
      });
    if (![390, 1440].includes(width)) return;
    await panel.getByRole("radio", { name: "Set bộ", exact: true }).check();
    await expect(page.locator("#shop h1")).toHaveText("Set bộ");
    await panel.getByLabel("Mức giá tối đa").selectOption("700000");
    await panel.getByLabel("Kích thước").selectOption("M");
    await expect(page).toHaveURL(/size=M/);
    await expect(panel).toBeVisible();
    await panel.getByLabel("Kích thước").selectOption("");
    await page.getByLabel("Sắp xếp").selectOption("low");
    await expect(page).toHaveURL(/sort=low/);
    await expect(results.locator("article").first()).toBeVisible();
    await panel.getByText("Xóa lọc", { exact: true }).click();
    await expect(page).toHaveURL(url);
    await expect(page.locator("#shop h1")).toHaveText("Tất cả sản phẩm");
  });
}
