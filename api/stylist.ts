import { groups } from "./clothing";
export function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d");
}
export function budget(q: string) {
  const text = normalize(q).replace(/\b(?:ad|mt|s|v)[ -]?\d{3}\b/g, " ");
  const compact = text.match(/\b(\d{1,3})\s*tr(\d{1,3})\b/);
  if (compact) return Number(compact[1] + "." + compact[2]) * 1e6;
  const m =
    text.match(
      /\b(?:duoi|toi da|tam|ngan sach|khoang|khong qua|co)\s*(\d+(?:[.,]\d+)*)\s*(k|trieu|tr|nghin|ngan)(?:d|vnd)?\b/,
    ) ??
    text.match(/\b(\d+(?:[.,]\d+)*)\s*(k|trieu|tr|nghin|ngan)(?:d|vnd)?\b/) ??
    text.match(
      /\b(?:duoi|toi da|tam|ngan sach|khoang|khong qua|co)?\s*(\d{5,9}|\d{1,3}(?:[.,]\d{3}){1,2})\s*(?:d|vnd|dong)?\b/,
    );
  if (!m || (!m[2] && m[1].replace(/[.,]/g, "").length < 5)) return;
  const n = m[2]
    ? Math.round(
        Number(m[1].replace(",", ".")) * (m[2].startsWith("tr") ? 1e6 : 1000),
      )
    : Number(m[1].replace(/[.,]/g, ""));
  if (n > 0 && n <= 2147483647) return n;
}
type Turn = { role: string; body: string };
const types: Record<string, string> = {
  "ao phong": "ao thun",
  "ao thun": "ao thun",
  "so mi": "so mi",
  "ao khoac": "ao khoac",
  "ao len": "ao len",
  hoodie: "hoodie",
  "chan vay": "chan vay",
  vay: "dam",
  dam: "dam",
  "quan tay": "quan tay",
  "quan au": "quan tay",
  "quan jean": "quan jeans",
  "quan jeans": "quan jeans",
  "tui xach": "tui xach",
  "kinh mat": "kinh mat",
  "mu luoi trai": "mu luoi trai",
  "khan lua": "khan lua",
  ao: "ao",
  quan: "quan",
};
const colors = [
  "Đen",
  "Trắng",
  "Hồng",
  "Xanh",
  "Nâu",
  "Kem",
  "Be",
  "Xám",
  "Ngà",
  "Đỏ",
  "Vàng",
  "Tím",
  "Cam",
];
export function preferences(history: Turn[], message: string) {
  let kind = "",
    color = "",
    size = "",
    category = "",
    occasion = "",
    max: number | undefined,
    anchor: number | undefined,
    cheaper = false,
    excluded = "";
  for (const t of [...history, { role: "user", body: message }]) {
    if (t.role === "assistant") {
      const fitted = t.body.match(
        /(?:^Theo bảng cỡ, bạn phù hợp|em gợi ý) size (2XL|XL|L|M|S)\b/,
      );
      if (fitted) size = fitted[1];
      const m = t.body.match(/Mẫu đầu tiên có giá ([\d.]+) ₫\.$/);
      if (m) anchor = Number(m[1].replaceAll(".", ""));
      continue;
    }
    const q =
      " " +
      normalize(t.body.replace(/(?<!\p{L})(?:đến|hông)(?!\p{L})/giu, " "))
        .replace(/[^a-z0-9]+/g, " ")
        .trim() +
      " ";
    const has = (w: string) => q.includes(" " + normalize(w) + " ");
    const type = Object.keys(types).find(
      (k) =>
        has(k) &&
        !(k === "dam" && has("dam cuoi")) &&
        !(k === "vay" && /vậy/i.test(t.body) && !/váy/i.test(t.body)),
    );
    const next = has("set") ? "" : type ? types[type] : "";
    const shade = colors.find((c) =>
      ["Đỏ", "Tím", "Cam", "Be"].includes(c)
        ? t.body
            .toLowerCase()
            .split(/[^\p{L}]+/u)
            .includes(c.toLowerCase()) || has("mau " + normalize(c))
        : has(c),
    );
    const group =
      groups.find(has) ||
      (has("set") ? "Set bộ" : next === "dam" ? "Váy Đầm" : undefined);
    const style =
      [
        "di lam",
        "di choi",
        "du tiec",
        "di hoc",
        "toi gian",
        "di bien",
        "thanh lich",
        "giu am",
      ].find(has) ||
      (has("cong so")
        ? "di lam"
        : has("di tiec") || has("dam cuoi") || has("di cuoi")
          ? "du tiec"
          : "");
    cheaper = has("re hon") || has("thap hon");
    if (
      (group && category !== group) ||
      (next && next !== kind) ||
      has("tim moi")
    ) {
      kind = color = size = category = occasion = excluded = "";
      max = anchor = undefined;
    }
    if (next) kind = next;
    if (group) category = group;
    if (style) occasion = style;
    if (shade) {
      if (
        /\b(?:khong(?: lay| thich| chon)?|tru|bo)(?: mau)? $/.test(
          q.split(" " + normalize(shade) + " ")[0] + " ",
        )
      ) {
        excluded = shade;
        color = "";
      } else {
        color = shade;
        excluded = "";
      }
    }
    const requested =
      q.match(/\b(?:size|sz|co)\s*(2\s*xl|xxl|xl|s|m|l)\b/)?.[1] ||
      q.match(/\b(?:2\s*xl|xxl)\b/)?.[0];
    if (requested)
      size = requested.replace(/\s/g, "").toUpperCase().replace("XXL", "2XL");
    max = budget(t.body) ?? max;
    if (cheaper && anchor) max = Math.min(max ?? Infinity, anchor - 1);
  }
  return {
    kind,
    color,
    size,
    category,
    occasion,
    max,
    anchor,
    cheaper,
    excluded,
  };
}
export type Preferences = ReturnType<typeof preferences>;
export function accepts(
  p: {
    name: string;
    description: string | null;
    productVariantList: {
      stock: number;
      color: { name: string };
      size: { name: string };
    }[];
  },
  f: Preferences,
) {
  const name = " " + normalize(p.name) + " ";
  if (
    f.kind &&
    !(
      name.includes(" " + f.kind + " ") ||
      (f.kind === "ao" && /so mi|hoodie/.test(name)) ||
      (f.kind === "dam" && name.includes(" vay "))
    )
  )
    return false;
  if (f.occasion && !normalize(p.description || "").includes(f.occasion)) {
    const category = normalize(
      (p as { category?: { name: string } }).category?.name || "",
    );
    const matches: Record<string, RegExp> = {
      "di lam": /set bo|cong so|vest|so mi|but chi/,
      "du tiec": /ao dai|vay dam|tieu thu|tiec/,
      "di choi": /set bo|vay dam/,
      "toi gian": /set bo|mang to/,
      "thanh lich": /ao dai|vest|cong so/,
      "giu am": /mang to/,
    };
    if (!matches[f.occasion]?.test(name + " " + category)) return false;
  }
  if (!p.productVariantList.length) return !f.color && !f.size && !f.excluded;
  return p.productVariantList.some((v) => matchesVariant(v, f));
}
export function matchesVariant(
  v: { stock: number; color: { name: string }; size: { name: string } },
  f: Preferences,
) {
  return (
    v.stock > 0 &&
    (!f.color || v.color.name === f.color) &&
    v.color.name !== f.excluded &&
    (!f.size || v.size.name === f.size)
  );
}
