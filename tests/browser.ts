import { test as base, expect } from "@playwright/test";
export { expect };
// Requests from the browser are served by the isolated Nest instance.
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route("http://127.0.0.1:3000/api/**", async (route) => {
      const target = new URL(route.request().url());
      target.port = "4100";
      const response = await route.fetch({ url: target.href });
      await route.fulfill({ response });
    });
    try {
      await use(page);
    } finally {
      await page.unrouteAll({ behavior: "wait" });
    }
  },
});
