import { groups } from "./groups";
export { groups };
export const sizeNames = ["S", "M", "L", "XL", "2XL"] as const;
export const sizeChart = sizeNames.map((name, index) => ({
  name,
  guide: [
    "Ngực 83–86, eo 64–68 cm",
    "Ngực 87–90, eo 69–72 cm",
    "Ngực 91–94, eo 73–76 cm",
    "Ngực 95–98, eo 77–80 cm",
    "Ngực 98–102, eo 80–85 cm",
  ][index],
}));
export const clothingCategory = { name: { in: groups } };
export const shopProduct = { deleted: false, category: clothingCategory };
export const clothingSize = { name: { in: [...sizeNames] } };
export function bySize(a: { name: string }, b: { name: string }) {
  const order: readonly string[] = sizeNames;
  return order.indexOf(a.name) - order.indexOf(b.name);
}

export const activeCollection = {
  OR: [
    { collectionProductList: { none: {} } },
    { collectionProductList: { some: { product: shopProduct } } },
  ],
};
