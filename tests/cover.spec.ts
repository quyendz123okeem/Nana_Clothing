import { test, expect } from "@playwright/test";
import { smallPhotos } from "../api/small-photos";

test("Ảnh bìa đồng nhất giữa cửa hàng, tìm kiếm bằng ảnh và trang chi tiết", async ({
  request,
}) => {
  const api = "http://127.0.0.1:3000/api/";
  const visual = await (await request.get(api + "products-visual")).json();
  const covers = new Map(
    visual.map((p: any) => [p.id, p.productImageList[0].url]),
  );
  for (let page = 1; ; page++) {
    const { items, total } = await (
      await request.get(api + "products?limit=60&page=" + page)
    ).json();
    expect(Array.isArray(items)).toBe(true);
    for (const p of items) {
      const url = p.productImageList[0]?.url;
      if (!url) continue;
      expect(covers.get(p.id)).toBe(url);
      const full = await (await request.get(api + "products/" + p.id)).json();
      expect(full.productImageList[0].url).toBe(url);
      if (
        full.productImageList.some(
          (i: { url: string }) => !smallPhotos.has(i.url),
        )
      ) {
        expect(smallPhotos.has(url)).toBe(false);
      }
    }
    if (page * 60 >= total) break;
  }
});
