import Storefront from "../../storefront";
import { cache } from "react";
import { notFound } from "next/navigation";
import type { Item } from "../../lib";
import "./product.css";
type Route = { params: Promise<{ id: string }> };
const getProduct = cache(async (id: string): Promise<Item> => {
  if (!/^[a-z0-9_-]+$/i.test(id)) notFound();
  const r = await fetch(
    (process.env.API_ORIGIN || "http://127.0.0.1:4000") + "/api/products/" + id,
    { cache: "no-store" },
  );
  if (r.status === 404) notFound();
  if (!r.ok) throw Error("Không tải được sản phẩm");
  return r.json();
});
export async function generateMetadata({ params }: Route) {
  const p = await getProduct((await params).id);
  return {
    title: p.name + " | NA&NA Clothing",
    description: p.description,
    alternates: { canonical: "/san-pham/" + p.id },
    openGraph: {
      title: p.name,
      description: p.description,
      images: p.productImageList.map((i) => i.url),
    },
  };
}
export default async function Product({ params }: Route) {
  const p = await getProduct((await params).id);
  const stock = p.productVariantList.filter((v) => v.stock > 0);
  const price = p.sale ?? p.price;
  const site = process.env.PUBLIC_URL || "http://localhost:3000";
  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.description,
    image: p.productImageList.map((i) => new URL(i.url, site).href),
    offers: {
      "@type": "Offer",
      priceCurrency: "VND",
      price,
      availability:
        "https://schema.org/" + (stock.length ? "InStock" : "OutOfStock"),
      url: site + "/san-pham/" + p.id,
    },
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(ld).replace(/</g, "\\u003c"),
        }}
      />
      <Storefront key={p.id} initialProduct={p} />
    </>
  );
}
