export type Item = {
  category?: { name: string };
  id: string;
  name: string;
  description: string;
  price: number;
  sale: number | null;
  material: string;
  productImageList: { url: string }[];
  productVariantList: Variant[];
  reviewList: {
    id: string;
    createdAt: string;
    body: string;
    rating: number;
    user: { name: string };
  }[];
  related?: Item[];
  together?: Item[];
  sold?: number;
};
export type Variant = {
  sku?: string;
  id: string;
  stock: number;
  color: { name: string };
  size: { name: string; guide: string };
};
export type Line = { variantId: string; quantity: number; p: Item };
export const money = (n: number) => n.toLocaleString("vi-VN") + " ₫";
export const photo = (p: Item) => p.productImageList[0]?.url || "/logo.png";
let refreshing: Promise<void> | undefined;
export function session(data?: any) {
  if (data)
    localStorage.setItem("auth", JSON.stringify({ access: data.access }));
  else localStorage.removeItem("auth");
}
export const auth = () => JSON.parse(localStorage.auth || "null");
export async function api(
  path: string,
  data?: any,
  method = data ? "POST" : "GET",
  retry = true,
): Promise<any> {
  const a = auth();
  const res = await fetch("/api/" + path, {
    cache: "no-store",
    method,
    headers: {
      "x-store": "1",
      ...(a ? { Authorization: "Bearer " + a.access } : {}),
      ...(data ? { "Content-Type": "application/json" } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  if (res.status === 401 && retry && a && !path.startsWith("auth/")) {
    if (auth()?.access !== a.access) return api(path, data, method, false);
    refreshing ??= api("auth/refresh", {}, "POST", false)
      .then(session)
      .catch(() => {
        session();
        throw Object.assign(
          Error("Phiên đã hết hạn. Vui lòng đăng nhập lại."),
          { status: 401 },
        );
      })
      .finally(() => {
        refreshing = undefined;
      });
    await refreshing;
    return api(path, data, method, false);
  }
  const result = await res.json().catch(() => null);
  if (!res.ok)
    throw Object.assign(
      Error(
        res.status === 429
          ? "Quá nhiều yêu cầu. Vui lòng đợi một phút rồi thử lại."
          : result?.message === "Unauthorized"
            ? "Vui lòng đăng nhập để tiếp tục."
            : result?.message === "Forbidden resource"
              ? "Tài khoản này không có quyền quản trị."
              : result?.message || "Không kết nối được máy chủ",
      ),
      { status: res.status },
    );
  if (
    method !== "GET" &&
    /^admin\/(import|data\/(product|productImage|productVariant|collectionProduct))(\/|$)/.test(
      path,
    )
  ) {
    try {
      localStorage.setItem("catalogUpdated", String(Date.now()));
    } catch {
      /* The update is already saved on the server. */
    }
  }
  return result;
}
export function form(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget)) as Record<
    string,
    string
  >;
}
