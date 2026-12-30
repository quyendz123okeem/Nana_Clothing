import { normalize, budget } from "./stylist";

export function materials(raw: string) {
  return [
    ...new Set(
      raw
        .split(/[,;/+]/)
        .map((part) =>
          part
            .trim()
            .replace(/^(?:(?:áo|quần|váy|chất|vải)\s+)+/iu, "")
            .replace(/\s+/g, " ")
            .trim(),
        )
        .filter((part) => part && !/^\d+\s*(lớp|tà)$/i.test(part))
        .map(
          (part) =>
            part[0].toUpperCase() +
            part
              .slice(1)
              .toLowerCase()
              .replace(
                /\b(nhật|hàn)\b/gi,
                (w) => w[0].toUpperCase() + w.slice(1),
              )
              .replace(/ ý(?= |$)/g, " Ý"),
        ),
    ),
  ];
}
const tokens = (s: string) =>
  normalize(s)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
export function keywords(q: string) {
  const text = budget(q)
    ? q
        .replace(
          /\b(?:\d{5,9}|\d{1,3}(?:[.,]\d{3}){1,2})\s*(?:d|vnd|dong)?\b/g,
          " ",
        )
        .replace(
          /\b(?:duoi|toi da|tam|ngan sach|khoang|khong qua|co)?\s*\d+(?:[.,]\d+)*\s*(?:trieu|tr\d*|k|nghin|ngan|d|vnd)\b|\b(?:duoi|toi da|tam|khoang)\s*\d+(?:[.,]\d+)*/g,
          " ",
        )
    : q;
  return tokens(
    text
      .replace(/\b(?:size|sz)\s*(?:2xl|xxl|xl|s|m|l)\b/g, " ")
      .replace(/\b(ad|mt|s|v)[ -](\d{3})\b/g, "$1$2"),
  ).filter(
    (w) =>
      !/^(duoi|tam|khoang|tim|cho|goi|outfit|muon|phoi|voi|nen|mot|gia|hang|mua|mau|ma|sku)$/.test(
        w,
      ),
  );
}
type Row = {
  id: string;
  name: string;
  description: string | null;
  material: string;
  category: { name: string };
  productVariantList: {
    sku: string;
    stock: number;
    color: { name: string };
    size: { name: string };
  }[];
};
export function relevance(
  p: Row,
  q: string,
  words: string[],
  size?: string,
  color?: string,
) {
  if (!q) return 1;
  const key = q
    .replace(/^ma |^sku /, "")
    .replace(/^(ad|mt|s|v)[ -](\d{3})$/, "$1$2");
  const eligible = p.productVariantList.filter(
    (v) =>
      (!size || v.size.name === size) &&
      (!color || v.color.name === color) &&
      (!(size || color) || v.stock > 0),
  );
  if (eligible.some((v) => normalize(v.sku) === key)) return 5;
  if (normalize(p.id) === key) return 4;
  if (normalize(p.name).trim().replace(/\s+/g, " ") === q) return 3;
  const fields = tokens(
    [
      p.id,
      p.name,
      p.description,
      p.category.name,
      p.material,
      ...eligible.map((v) => v.color.name),
    ].join(" "),
  );
  if (!words.length) return size || color || budget(q) ? 1 : 0;
  if (
    words.every(
      (w) =>
        fields.includes(w) ||
        fields.some((t) => t.startsWith(w) && w.length >= 3 && !/\d/.test(w)),
    )
  )
    return 2;
  return 0;
}
