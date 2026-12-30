import { PrismaClient } from "@prisma/client";
import { sizeChart } from "../api/clothing";
export async function configureClothing(db: PrismaClient) {
  return db.$transaction(async (t) => {
    for (const { name, guide } of sizeChart)
      await t.size.upsert({
        where: { name },
        create: { name, guide },
        update: { guide },
      });
    const hidden = await t.product.updateMany({
      where: { deleted: false, category: { name: "Phụ kiện" } },
      data: { deleted: true },
    });
    // Only extend the original demo colour runs. Never infer stock from another size.
    const size = await t.size.findUniqueOrThrow({ where: { name: "2XL" } });
    const runs = await t.productVariant.findMany({
      where: {
        size: { name: "XL" },
        product: { deleted: false },
        sku: { startsWith: "NA-" },
      },
    });
    const added = await t.productVariant.createMany({
      data: runs
        .filter((v) => /^NA-\d+-[01]XL$/.test(v.sku))
        .map((v) => ({
          productId: v.productId,
          colorId: v.colorId,
          sizeId: size.id,
          sku: v.sku.replace(/XL$/, "2XL"),
          stock: 0,
        })),
      skipDuplicates: true,
    });
    return { hidden: hidden.count, added: added.count };
  });
}
