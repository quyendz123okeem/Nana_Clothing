import { shopProduct } from "./clothing";
import { db } from "./core";
import { embed } from "./catalog";
async function index() {
  const products = await db.product.findMany({
    where: { ...shopProduct, productEmbeddingList: null },
    include: { category: true },
  });
  for (let i = 0; i < products.length; i += 32) {
    const batch = products.slice(i, i + 32);
    const sources = batch.map((p) =>
      [p.name, p.description, p.material, p.category.name].join(" "),
    );
    const vectors = await embed(sources);
    await db.$transaction(
      batch.map((p, j) =>
        db.productEmbedding.create({
          data: { productId: p.id, source: sources[j], vector: vectors[j] },
        }),
      ),
    );
  }
  console.log("Đã lập chỉ mục", products.length);
}
index().finally(() => db.$disconnect());
