// Image/Size/Bảng size.jpg and Bảng size ( Số đo 3 vòng).jpg.
// Ranges are inclusive. Never interpolate across a gap in the shop chart.
export const shopChart = [
  { name: "S", short: [42, 47], tall: [48, 50], hip: [86, 89] },
  { name: "M", short: [48, 54], tall: [53, 56], hip: [90, 93] },
  { name: "L", short: [55, 59], tall: [57, 62], hip: [94, 96] },
  { name: "XL", short: [60, 64], tall: [63, 66], hip: [98, 100] },
  { name: "2XL", short: [65, 69], tall: [67, 72], hip: [101, 105] },
] as const;
export const contact = {
  address:
    "Nhà số 2, ngách 2, ngõ 30/30A, đường Lê Trọng Tấn, phường Hà Đông, Hà Nội",
  phone: "0348822282",
  tiktok: "https://www.tiktok.com/@2naclothing",
  shopee: "https://shopee.vn/2naclothing",
};
export function weightSize(kg: number, cm?: number) {
  const match = (key: "short" | "tall") =>
    shopChart.find((r) => kg >= r[key][0] && kg <= r[key][1])?.name;
  if (cm === undefined)
    return match("short") === match("tall") ? match("short") : undefined;
  if (cm >= 150 && cm <= 160) return match("short");
  if (cm >= 161 && cm <= 170) return match("tall");
}
export const chartText = (key: "short" | "tall") =>
  shopChart.map((r) => r.name + " " + r[key].join("–") + " kg").join(", ");
