export const dynamic = "force-dynamic";
export default async function sitemap() {
  const site = process.env.PUBLIC_URL || "http://localhost:3000";
  const response = await fetch(
    (process.env.API_ORIGIN || "http://127.0.0.1:4000") + "/api/sitemap",
    { cache: "no-store" },
  );
  if (!response.ok) throw Error("Không tải được danh mục");
  const products: { id: string; updatedAt: string }[] = await response.json();
  return [
    { url: site },
    ...products.map((p) => ({
      url: site + "/san-pham/" + p.id,
      lastModified: p.updatedAt,
    })),
  ];
}
