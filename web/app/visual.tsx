"use client";
import { useState } from "react";
import { api, Item, money } from "./lib";
import { ImagePlus } from "lucide-react";
type Candidate = Pick<
  Item,
  "id" | "name" | "price" | "sale" | "productImageList"
>;
async function features(blob: Blob) {
  const bitmap = await createImageBitmap(blob, {
    resizeWidth: 48,
    resizeHeight: 48,
    resizeQuality: "high",
  });
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 48;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, 48, 48);
  bitmap.close();
  const pixels = ctx.getImageData(0, 0, 48, 48).data;
  const vector = new Float32Array(6 * 6 * 4);
  for (let y = 0; y < 48; y++)
    for (let x = 0; x < 48; x++) {
      const i = (y * 48 + x) * 4,
        index = (Math.floor(y / 8) * 6 + Math.floor(x / 8)) * 4;
      for (let j = 0; j < 3; j++) vector[index + j] += pixels[i + j] / 64;
      if (x && y)
        vector[index + 3] +=
          (Math.abs(pixels[i + 1] - pixels[i - 3]) +
            Math.abs(pixels[i + 1] - pixels[i - 191])) /
          64;
    }
  return vector;
}
export default function VisualSearch() {
  const [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false),
    [matches, setMatches] = useState<Candidate[]>([]);
  async function find(file: File) {
    setBusy(true);
    setMatches([]);
    setStatus("Đang so khớp ảnh…");
    try {
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size > 6000000
      )
        throw Error("Chọn PNG, JPEG hoặc WebP tối đa 6 MB.");
      const target = await features(file);
      const products: Candidate[] = await api("products-visual");
      const urls = [...new Set(products.map((p) => p.productImageList[0].url))];
      const distances = new Map<string, number>();
      async function compare() {
        while (urls.length) {
          const url = urls.pop()!;
          try {
            const r = await fetch(url, {
              credentials: "omit",
              signal: AbortSignal.timeout(6000),
            });
            if (!r.ok) continue;
            const v = await features(await r.blob());
            const distance = v.reduce(
              (sum, n, i) => sum + (n - target[i]) ** 2,
              0,
            );
            distances.set(url, distance);
          } catch {
            continue;
          }
        }
      }
      await Promise.all(Array.from({ length: 4 }, compare));
      const seen = new Set<string>();
      const best = products
        .filter((p) => {
          const url = p.productImageList[0].url;
          if (!distances.has(url) || seen.has(url)) return false;
          seen.add(url);
          return true;
        })
        .sort(
          (a, b) =>
            distances.get(a.productImageList[0].url)! -
            distances.get(b.productImageList[0].url)!,
        )
        .slice(0, 6);
      setMatches(best);
      setStatus(
        best.length
          ? "Các mẫu có màu sắc và bố cục gần nhất"
          : "Chưa có ảnh sản phẩm để so sánh.",
      );
    } catch (e: any) {
      setStatus(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <label className="outlined cursor-pointer">
        <ImagePlus size={18} />
        Tìm bằng ảnh
        <input
          className="sr-only"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) find(f);
            e.target.value = "";
          }}
        />
      </label>
      <p>Ảnh được so sánh ngay trên thiết bị của bạn theo màu sắc và bố cục.</p>
      <p role="status">{status}</p>
      {matches.map((p) => (
        <a className="mini" key={p.id} href={"/san-pham/" + p.id}>
          <img alt="" src={p.productImageList[0].url} />
          <span>
            {p.name}
            <br />
            {money(p.sale ?? p.price)}
          </span>
        </a>
      ))}
    </div>
  );
}
