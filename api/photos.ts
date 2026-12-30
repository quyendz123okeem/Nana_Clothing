import { smallPhotos } from "./small-photos";
type Gallery = { productImageList: { url: string }[] };

// Keep the original files available for staff, even if better photos exist.
export function sortPhotos<T extends Gallery>(product: T) {
  product.productImageList.sort(
    (a, b) => Number(smallPhotos.has(a.url)) - Number(smallPhotos.has(b.url)),
  );
  return product;
}
export function storefrontPhotos<T extends Gallery>(product: T) {
  const full = product.productImageList.filter((i) => !smallPhotos.has(i.url));
  if (full.length) product.productImageList = full;
  return product;
}
