"use client";
import { shopChart, contact } from "../../api/shop-chart";
import { smallPhotos } from "../../api/small-photos";
import { groups } from "../../api/groups";
import { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  Heart,
  Menu,
  Search,
  ShoppingBag,
  Truck,
  RefreshCw,
  ShieldCheck,
  MessageCircleMore,
  UserRound,
  X,
  SlidersHorizontal,
  Trash2,
  Send,
  ArrowUpRight,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { motion } from "framer-motion";
import { api, auth, form, Item, Line, money, photo, session } from "./lib";
import VisualSearch from "./visual";
import Lookup from "./tracking";
import Reviews from "./reviews";
import Account from "./account";
const palette: Record<string, string> = {
  Đen: "#292725",
  Trắng: "#fff",
  Ngà: "#f6ecdc",
  Kem: "#e9d9bc",
  Hồng: "#dfa5ad",
  Nâu: "#835942",
  Xám: "#a3a19d",
  Be: "#c7b092",
  Xanh: "#6789a5",
};
const sorts = {
  new: "Hàng mới",
  best: "Bán chạy",
  sale: "Giảm giá",
  popular: "Phổ biến",
  low: "Giá tăng dần",
  high: "Giá giảm dần",
};
export default function Storefront({
  initialProduct,
}: {
  initialProduct?: Item;
}) {
  const [ready, readyToBrowse] = useState(false);
  const [chatDetail, setChatDetail] = useState(false);
  const [catalog, setCatalog] = useState(false);
  const [categoryPhotos, setCategoryPhotos] = useState<
    Record<string, string | null>
  >({});
  const [options, O] = useState<any>({}),
    [items, I] = useState<Item[]>([]),
    [filters, F] = useState<Record<string, string>>({ sort: "new" }),
    [total, T] = useState(0),
    [panel, P] = useState(""),
    [dark, D] = useState(false),
    [loading, L] = useState(true),
    [error, E] = useState(""),
    [toast, N] = useState(""),
    [user, U] = useState<any>(),
    [likes, W] = useState<Item[]>([]),
    [cart, C] = useState<Line[]>([]),
    [p, S] = useState<Item | undefined>(initialProduct),
    [variant, V] = useState(
      initialProduct?.productVariantList.find((v) => v.stock)?.id || "",
    ),
    [image, A] = useState(0),
    [show, B] = useState(false),
    [suggest, R] = useState<Item[]>([]),
    [methods, M] = useState<string[]>([]),
    [code, K] = useState(""),
    [quote, Q] = useState<any>(),
    [busy, H] = useState(false),
    [receipt, J] = useState<any>(),
    [messages, G] = useState<any[]>([]),
    [message, Y] = useState(""),
    [chatId, Z] = useState(""),
    [query, search] = useState(""),
    [direct, buy] = useState<Line[]>([]);
  const quoteRequest = useRef(0),
    cartWrite = useRef(Promise.resolve()),
    [quoteError, setQuoteError] = useState(""),
    [isQuoting, setIsQuoting] = useState(false);
  const timer = useRef<any>(null),
    end = useRef<HTMLDivElement>(null);
  function note(s: string) {
    N(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => N(""), 3800);
  }
  async function run(fn: () => Promise<void>) {
    try {
      await fn();
    } catch (e: any) {
      note(e.message);
    }
  }
  async function account() {
    const guest: Line[] = JSON.parse(localStorage.cart || "[]"),
      favorites: Item[] = JSON.parse(localStorage.likes || "[]");
    if (guest.length || favorites.length) {
      const merged = await api("cart/merge", {
        items: lines(guest),
        likes: favorites.map((i) => i.id),
      });
      if (merged.adjusted)
        note(
          "Một số sản phẩm trong giỏ đã thay đổi số lượng do giới hạn tồn kho.",
        );
      localStorage.removeItem("cart");
      localStorage.removeItem("likes");
    }
    const u = await api("users/me");
    U(u);
    const cartItems = await api("cart");
    const saved = await Promise.all(
      cartItems.map(async (l: any) => ({
        ...l,
        p: await api("products/" + l.variant.productId),
      })),
    );
    C(saved);
    W(
      await Promise.all(
        u.wishlistList.map((w: any) =>
          api("products/" + w.productId).catch(() => null),
        ),
      ).then((a) => a.filter(Boolean)),
    );
    const last = await api("ai/chat/latest");
    G(last.messages);
    Z(last.session || "");
  }
  useEffect(() => {
    function restoreBrowse() {
      const url = new URLSearchParams(location.search);
      const active = url.get("shop") === "1" || url.has("q");
      const restored: Record<string, string> = { sort: "new" };
      if (url.has("category") && !groups.includes(url.get("category")!)) {
        url.delete("category");
        url.delete("page");
        history.replaceState(
          history.state,
          "",
          location.pathname + (url.size ? "?" + url : "") + location.hash,
        );
      }
      if (active)
        for (const key of [
          "category",
          "sort",
          "q",
          "color",
          "size",
          "brand",
          "material",
          "collection",
          "min",
          "max",
          "page",
        ]) {
          const val = url.get(key);
          if (
            val &&
            (!["min", "max", "page"].includes(key) ||
              (/^\d{1,8}$/.test(val) && Number(val) > 0))
          )
            restored[key] = val;
        }
      L(true);
      setCatalog(active);
      F(restored);
      search(restored.q || "");
      P("");
      B(false);
    }
    restoreBrowse();
    readyToBrowse(true);
    window.addEventListener("popstate", restoreBrowse);
    D(localStorage.theme === "dark");
    const isDemo = (item: Item) =>
      (item.category && !groups.includes(item.category.name)) ||
      item.productVariantList?.some((v) =>
        /^NA-(?:[0-9]|[1-3][0-9]|4[0-7])-[01](?:S|M|L|XL|2XL|Free)$/.test(
          v.sku || "",
        ),
      );
    C(JSON.parse(localStorage.cart || "[]").filter((l: Line) => !isDemo(l.p)));
    W(
      JSON.parse(localStorage.likes || "[]").filter(
        (item: Item) => !isDemo(item),
      ),
    );
    run(async () => {
      O(await api("options"));
      if (initialProduct) await reloadProduct(initialProduct.id);
      M(await api("payments"));
      const selected = new URLSearchParams(location.search).get("product");
      if (selected)
        detail(await api("products/" + encodeURIComponent(selected)));
      if (auth()) await account();
      R((await api("ai/recommendations")).items);
    });
    return () => window.removeEventListener("popstate", restoreBrowse);
  }, []);
  useEffect(() => {
    if (initialProduct || !ready) return;
    let active = true;
    L(true);
    E("");
    api(
      !catalog && !filters.category
        ? "latest-products"
        : "products?" + new URLSearchParams(filters),
    )
      .then((r) => {
        if (active) {
          if (r.covers) setCategoryPhotos(r.covers);
          I(r.items);
          T(r.total);
        }
      })
      .catch((e) => active && E(e.message))
      .finally(() => active && L(false));
    return () => {
      active = false;
    };
  }, [filters, catalog, ready]);
  useEffect(() => {
    if (panel === "Trợ lý thời trang")
      end.current?.scrollIntoView({ block: "nearest" });
  }, [messages, panel]);
  function browse(data: Record<string, string> = {}, keepOpen = false) {
    L(true);
    E("");
    const url =
      "?" +
      new URLSearchParams({
        shop: "1",
        ...Object.fromEntries(Object.entries(data).filter(([, v]) => v)),
      });
    if (initialProduct) {
      location.assign("/" + url);
      return;
    }
    if (url !== location.search) window.history.pushState(null, "", url);
    setCatalog(true);
    if (!keepOpen) B(false);
    F({
      sort: "new",
      ...Object.fromEntries(Object.entries(data).filter(([, v]) => !!v)),
    });
    P("");
    search(data.q || "");
    if (!keepOpen)
      requestAnimationFrame(() =>
        window.scrollTo({ top: 0, behavior: "instant" }),
      );
  }
  useEffect(() => {
    function refresh(e: StorageEvent) {
      if (e.key !== "stockUpdated" && e.key !== "catalogUpdated") return;
      tickStock((x) => x + 1);
      F((old) => ({ ...old }));
      run(async () => {
        O(await api("options"));
        if (!catalog && filters.category)
          setCategoryPhotos((await api("latest-products")).covers);
        if (p && (initialProduct || panel === "Chi tiết sản phẩm"))
          await reloadProduct(p.id);
        R((await api("ai/recommendations")).items);
      });
    }
    const focused = () => {
      if (panel === "Giỏ hàng") tickStock((x) => x + 1);
      if (p && (initialProduct || panel === "Chi tiết sản phẩm"))
        run(() => reloadProduct(p.id));
    };
    window.addEventListener("focus", focused);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("focus", focused);
      window.removeEventListener("storage", refresh);
    };
  }, [p, panel, catalog, filters.category]);
  const selectedProduct = useRef(initialProduct?.id || "");
  const productRequest = useRef(0);
  async function reloadProduct(id: string) {
    const ticket = ++productRequest.current;
    const full: Item = await api("products/" + encodeURIComponent(id));
    if (ticket !== productRequest.current || selectedProduct.current !== id)
      return;
    S(full);
    V((old) =>
      full.productVariantList.some((v) => v.id === old && v.stock > 0)
        ? old
        : full.productVariantList.find((v) => v.stock > 0)?.id || "",
    );
  }
  function detail(item: Item) {
    if (initialProduct) {
      location.assign("/san-pham/" + encodeURIComponent(item.id));
      return;
    }
    selectedProduct.current = item.id;
    setChatDetail(panel === "Trợ lý thời trang");
    S(item);
    A(0);
    V(item.productVariantList.find((v) => v.stock)?.id || "");
    P("Chi tiết sản phẩm");
    run(() => reloadProduct(item.id));
  }
  function like(item: Item) {
    run(async () => {
      const liked = likes.some((l) => l.id === item.id);
      if (user) await api("wishlist", { productId: item.id });
      const next = liked
        ? likes.filter((l) => l.id !== item.id)
        : [...likes, item];
      W(next);
      if (!user) localStorage.likes = JSON.stringify(next);
      note(liked ? "Đã bỏ yêu thích" : "Đã thêm vào yêu thích");
    });
  }
  const cartRevision = useRef(0);
  const [checkingCart, checking] = useState(false);
  const [cartFailure, cartError] = useState("");
  const [stockTick, tickStock] = useState(0);
  useEffect(() => {
    if (panel !== "Giỏ hàng" || !cart.length) {
      checking(false);
      return;
    }
    let alive = true;
    const revision = cartRevision.current;
    checking(true);
    cartError("");
    const byId = new Map(
      [...new Set(cart.map((l) => l.p.id))].map((id) => [
        id,
        api("products/" + encodeURIComponent(id)),
      ]),
    );
    Promise.all(cart.map(async (l) => ({ ...l, p: await byId.get(l.p.id) })))
      .then((rows) => {
        if (!alive || revision !== cartRevision.current) return;
        C(rows);
        if (!auth()) localStorage.cart = JSON.stringify(rows);
      })
      .catch(() => {
        if (alive) cartError("Không thể tải tồn kho. Vui lòng thử lại.");
      })
      .finally(() => {
        if (alive) checking(false);
      });
    return () => {
      alive = false;
    };
  }, [panel, stockTick, cart.length]);
  const invalidLine = (l: Line) =>
    l.quantity >
    (l.p.productVariantList.find((x) => x.id === l.variantId)?.stock ?? 0);
  const checkout = direct.length ? direct : cart;
  const lines = (list: Line[]) =>
    list.map(({ variantId, quantity }) => ({ variantId, quantity }));
  function update(list: Line[]) {
    const next: Line[] = [];
    for (const l of list.filter((l) => l.quantity > 0)) {
      const prev = next.find((x) => x.variantId === l.variantId);
      if (prev) prev.quantity += l.quantity;
      else next.push({ ...l });
      if (
        (prev || l).quantity >
        Math.min(
          50,
          l.p.productVariantList.find((v) => v.id === l.variantId)?.stock ?? 0,
        )
      ) {
        if (
          !prev &&
          cart.some(
            (old) =>
              old.variantId === l.variantId && old.quantity >= l.quantity,
          )
        )
          continue;
        note("Không đủ tồn kho");
        return false;
      }
    }
    if (next.length > 50) {
      note("Giỏ hàng chỉ chứa tối đa 50 biến thể.");
      return false;
    }
    const revision = ++cartRevision.current;
    C(next);
    Q(null);
    if (user) {
      if (next.some(invalidLine)) return true;
      cartWrite.current = cartWrite.current
        .then(() => api("cart", { items: lines(next) }))
        .catch(async (err) => {
          note(err.message);
          if (revision !== cartRevision.current) return;
          const stored = await api("cart").catch(() => null);
          if (!stored || revision !== cartRevision.current) return;
          const rows = await Promise.all(
            stored.map(async (l: any) => ({
              ...l,
              p: await api(
                "products/" + encodeURIComponent(l.variant.productId),
              ),
            })),
          );
          if (revision === cartRevision.current) C(rows);
        })
        .catch(() =>
          cartError("Chưa đồng bộ được giỏ hàng. Hãy tải lại trang."),
        );
    } else localStorage.cart = JSON.stringify(next);
    return true;
  }
  async function calculate(list = checkout, coupon = code) {
    const id = ++quoteRequest.current;
    Q(null);
    setQuoteError("");
    setIsQuoting(true);
    try {
      await cartWrite.current;
      const result = await api("coupons/quote", {
        items: lines(list),
        code: coupon,
      });
      if (id === quoteRequest.current) Q(result);
    } catch (e: any) {
      if (id === quoteRequest.current) setQuoteError(e.message);
    } finally {
      if (id === quoteRequest.current) setIsQuoting(false);
    }
  }
  function startPayment(list: Line[], instant: boolean) {
    buy(instant ? list : []);
    K("");
    P("Thanh toán");
    void calculate(list, "");
  }
  function ask(text: string) {
    P("Trợ lý thời trang");
    Y(text);
  }
  async function send(messageToSend = message) {
    const message = messageToSend.trim();
    if (!message.trim() || busy) return;
    H(true);
    Y("");
    G((m) => [...m, { role: "user", body: message }]);
    try {
      const a = await api("ai/chat", { message, session: chatId || undefined });
      Z(a.session);
      G((m) => [...m, { role: "assistant", body: a.reply, ...a }]);
    } catch (e: any) {
      G((m) => [...m, { role: "assistant", body: e.message, retry: message }]);
    } finally {
      H(false);
    }
  }
  const mini = (item: Item) => (
    <button key={item.id} className="mini" onClick={() => detail(item)}>
      <img src={photo(item)} alt="" />
      <span>
        {item.name}
        <br />
        {money(item.sale ?? item.price)}
      </span>
      <ArrowUpRight size={16} />
    </button>
  );
  const cards = (rows: Item[]) => (
    <div className="cards">
      {rows.map((item) => (
        <article key={item.id}>
          <div className="picture">
            <button
              onClick={() => detail(item)}
              aria-label={"Xem " + item.name}
            >
              <img
                className={
                  smallPhotos.has(photo(item)) ? "smallSource" : undefined
                }
                loading="lazy"
                alt={item.name}
                src={photo(item)}
              />
              <span className="quick">Xem nhanh</span>
            </button>
            <small className={item.sale ? "sale" : ""}>
              {!item.productVariantList.length
                ? "Xem mẫu"
                : item.sale
                  ? "SALE"
                  : item.sold
                    ? "BESTSELLER"
                    : "NEW"}
            </small>
            <button
              className="heart"
              aria-label="Yêu thích"
              aria-pressed={likes.some((l) => l.id === item.id)}
              onClick={() => like(item)}
            >
              <Heart
                size={19}
                fill={
                  likes.some((l) => l.id === item.id) ? "currentColor" : "none"
                }
              />
            </button>
          </div>
          <a href={"/san-pham/" + item.id}>{item.name}</a>
          <div>
            {money(item.sale ?? item.price)}{" "}
            {item.sale && <del>{money(item.price)}</del>}
          </div>
          <div className="swatches">
            {Array.from(
              new Set(
                item.productVariantList
                  .filter((v) => v.stock)
                  .map((v) => v.color.name),
              ),
            ).map((c) => (
              <button
                key={c}
                title={c}
                aria-label={"Chọn màu " + c}
                style={{ background: palette[c] || c }}
                onClick={() => {
                  detail(item);
                  V(
                    item.productVariantList.find(
                      (v) => v.stock && v.color.name === c,
                    )!.id,
                  );
                }}
              />
            ))}
          </div>
        </article>
      ))}
    </div>
  );
  const categories = groups;
  function setTheme(isDark: boolean) {
    D(isDark);
    localStorage.theme = isDark ? "dark" : "light";
  }
  const nav = (
    <>
      <button
        className={
          catalog && !filters.category && filters.sort !== "sale"
            ? "current"
            : ""
        }
        onClick={() => browse()}
      >
        Cửa hàng
      </button>
      {categories.map((c) => (
        <button
          key={c}
          className={catalog && filters.category === c ? "current" : ""}
          onClick={() => browse({ category: c })}
        >
          {c}
        </button>
      ))}
      <button
        className={filters.sort === "sale" ? "current" : ""}
        onClick={() => browse({ sort: "sale" })}
      >
        Sale
      </button>
    </>
  );
  const brand = (
    <a href="/" className="logo" aria-label="NA&NA Clothing — Trang chủ">
      <img src="/logo.png" alt="" />
      <span>
        <strong>NA&NA</strong>CLOTHING
      </span>
    </a>
  );
  const all = (
    <button className="all" onClick={() => browse()}>
      Xem tất cả
    </button>
  );
  const shipping = options.freeFrom
    ? money(options.freeFrom).replace(" ", "")
    : "";
  const setFilter = (key: string, value: string) =>
    browse({ ...filters, [key]: value, page: "1" }, true);
  const v = p?.productVariantList.find((v) => v.id === variant);
  const page = Number(filters.page || 1);
  const cartTotal = cart.reduce(
    (a, l) => a + l.quantity * (l.p.sale ?? l.p.price),
    0,
  );
  const productView = p && (
    <div className={initialProduct ? "productLayout" : "stack"} key={p.id}>
      <div className="gallery stack">
        {chatDetail && (
          <button className="returnChat" onClick={() => P("Trợ lý thời trang")}>
            ← Quay lại tư vấn
          </button>
        )}
        <div className="zoom">
          <img
            className={
              smallPhotos.has(p.productImageList[image]?.url || photo(p))
                ? "smallSource"
                : undefined
            }
            src={p.productImageList[image]?.url || photo(p)}
            alt={p.name}
          />
        </div>
        {p.productImageList.length > 1 && (
          <div className="thumbStrip">
            {p.productImageList.map((pic, i) => (
              <button
                key={i}
                type="button"
                disabled={!ready}
                aria-pressed={image === i}
                onClick={() => A(i)}
              >
                <img width="55" alt={"Ảnh " + (i + 1)} src={pic.url} />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="stack productInfo">
        {initialProduct ? <h1>{p.name}</h1> : <h2>{p.name}</h2>}
        <b>
          {money(p.sale ?? p.price)} {p.sale && <del>{money(p.price)}</del>}
        </b>
        <p>
          {p.description} · {p.material}
        </p>
        {p.productVariantList.length ? (
          <>
            {" "}
            <label htmlFor="variant">Màu và kích thước</label>
            <select
              id="variant"
              value={variant}
              onChange={(e) => V(e.target.value)}
            >
              {p.productVariantList.map((l) => (
                <option value={l.id} disabled={!l.stock} key={l.id}>
                  {l.color.name} / {l.size.name} · Còn {l.stock}
                </option>
              ))}
            </select>
            <p>{v?.size.guide || (!v ? "Hết hàng" : "")}</p>
          </>
        ) : (
          <p>
            Đang cập nhật số lượng theo màu và kích thước. Mẫu này chưa nhận đặt
            hàng.
          </p>
        )}
        <details className="sizeTable">
          <summary>Bảng kích thước (cm) và cân nặng (kg)</summary>
          <p>
            Chị tham khảo theo chiều cao và cân nặng trước nhé. Nếu nằm giữa hai
            cỡ, chị có thể đối chiếu thêm số đo.
          </p>
          <table
            style={{ width: "100%", fontSize: "0.9em", textAlign: "center" }}
          >
            <thead>
              <tr>
                <th>Size</th>
                <th>1m50–1m60</th>
                <th>1m61–1m70</th>
              </tr>
            </thead>
            <tbody>
              {shopChart.map((row) => (
                <tr key={row.name}>
                  <th scope="row">{row.name}</th>
                  <td>{row.short.join("–")} kg</td>
                  <td>{row.tall.join("–")} kg</td>
                </tr>
              ))}
            </tbody>
          </table>
          {options.sizes?.map((size: any) => (
            <p key={size.name}>
              <strong>{size.name}</strong> · {size.guide} · Mông{" "}
              {shopChart.find((r) => r.name === size.name)?.hip.join("–")} cm
            </p>
          ))}
        </details>
        <div className="row">
          {!!p.productVariantList.length && (
            <>
              <button
                disabled={!v?.stock}
                className="solid"
                onClick={() => {
                  if (
                    update([...cart, { p, variantId: variant, quantity: 1 }])
                  ) {
                    note("Đã thêm vào giỏ");
                    P("Giỏ hàng");
                  }
                }}
              >
                Thêm vào giỏ
              </button>
              <button
                disabled={!v?.stock}
                className="outlined"
                onClick={() => {
                  startPayment([{ p, variantId: variant, quantity: 1 }], true);
                }}
              >
                Mua ngay
              </button>
            </>
          )}
          <button
            onClick={() => like(p)}
            aria-label="Lưu"
            aria-pressed={likes.some((l) => l.id === p.id)}
          >
            <Heart
              fill={likes.some((l) => l.id === p.id) ? "currentColor" : "none"}
            />
          </button>
        </div>
        <button disabled={!ready} onClick={() => ask("Tư vấn size " + p.name + " cho tôi")}>
          Tư vấn size
        </button>
        <button onClick={() => ask("Phối đồ với " + p.name)}>
          Gợi ý phối đồ
        </button>
        <Reviews key={p.id} productId={p.id} initial={p.reviewList} />
        {!!p.together?.length && <b>Thường mua cùng</b>}
        {p.together?.map(mini)}
        <b>Sản phẩm tương tự</b>
        {p.related?.map(mini)}
      </div>
    </div>
  );
  return (
    <div className={dark ? "dark" : ""}>
      {options.preview && (
        <div className="qaFlag">
          MÔI TRƯỜNG THỬ · Tồn kho và đơn hàng mô phỏng
        </div>
      )}
      <header>
        <button
          className="mobile"
          aria-label="Danh mục"
          onClick={() => P("Danh mục")}
        >
          <Menu />
        </button>
        {brand}
        <nav>{nav}</nav>
        <div className="tools">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              browse({
                ...(catalog ? filters : {}),
                q: query.trim(),
                page: "1",
              });
            }}
          >
            <button
              aria-label="Tìm kiếm"
              type="button"
              onClick={() => P("Tìm kiếm")}
            >
              <Search />
            </button>
            <input
              placeholder="Tìm sản phẩm"
              aria-label="Tìm kiếm sản phẩm"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </form>

          <button aria-label="Tài khoản" onClick={() => P("Tài khoản")}>
            <UserRound />
          </button>
          <button aria-label="Yêu thích" onClick={() => P("Yêu thích")}>
            <Heart fill={likes.length ? "currentColor" : "none"} />
          </button>
          <button
            className="bag"
            aria-label="Giỏ hàng"
            onClick={() => P("Giỏ hàng")}
          >
            <ShoppingBag />
            {!!cart.length && <b>{cart.reduce((s, l) => s + l.quantity, 0)}</b>}
          </button>
        </div>
      </header>
      <div className="notice">
        {shipping
          ? "Miễn phí vận chuyển cho đơn từ " + shipping
          : "NA&NA Clothing"}
      </div>
      {initialProduct ? (
        <main className="productPage">
          <a href="/?shop=1">← Cửa hàng</a>
          {productView}
        </main>
      ) : (
        <main className="store">
          {!catalog && (
            <>
              <h1 className="sr-only">Bộ sưu tập NA&NA Clothing</h1>
              <button
                className="hero"
                aria-label="Khám phá bộ sưu tập"
                onClick={() => {
                  const href = options.banner?.href;
                  if (href && href !== "#shop") location.assign(href);
                  else browse();
                }}
              >
                <img
                  fetchPriority="high"
                  alt={options.banner?.title || "NA&NA Clothing Collection"}
                  src={options.banner?.url || "/banner.png"}
                />
              </button>
              <div className="benefits wrap">
                {[
                  [
                    Truck,
                    "Giao hàng toàn quốc",
                    shipping
                      ? "Miễn phí đơn từ " + shipping
                      : "Giao hàng tận nơi",
                  ],
                  [RefreshCw, "Mua sắm dễ dàng", "Chọn size, màu theo nhu cầu"],
                  [
                    ShieldCheck,
                    "Thanh toán linh hoạt",
                    "Thanh toán khi nhận hàng",
                  ],
                ].map(([Icon, title, description]: any) => (
                  <div key={title}>
                    <Icon size={23} />
                    <span>
                      <b>{title}</b>
                      {description}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
          <section className="wrap" id="shop">
            {catalog ? (
              <>
                <h1>
                  {filters.q
                    ? "Tìm kiếm “" + filters.q + "”"
                    : filters.category ||
                      filters.collection ||
                      (filters.sort === "sale"
                        ? "Giảm giá"
                        : "Tất cả sản phẩm")}
                </h1>
                <p>Khám phá những lựa chọn phù hợp với phong cách của bạn.</p>
                <div className="applied">
                  {Object.entries(filters)
                    .filter(([k, v]) => v && !["page", "sort"].includes(k))
                    .map(([k, v]) => (
                      <button key={k} onClick={() => setFilter(k, "")}>
                        {k === "min"
                          ? "Từ " + money(Number(v))
                          : k === "max"
                            ? "Đến " + money(Number(v))
                            : v}{" "}
                        <X size={14} />
                      </button>
                    ))}
                </div>
              </>
            ) : (
              <>
                <div className="sectionTitle">
                  <div>
                    <h2>Mới nhất tại NA&NA Clothing</h2>
                    <p>Những thiết kế dành cho nhịp sống hiện đại.</p>
                  </div>
                  {all}
                </div>
                <div className="chips">
                  {["", ...categories].map((c) => (
                    <button
                      key={c}
                      aria-pressed={(filters.category || "") === c}
                      onClick={() => {
                        L(true);
                        F(c ? { sort: "new", category: c } : { sort: "new" });
                      }}
                    >
                      {c || "Tất cả"}
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className={catalog ? "catalog" : ""}>
              {catalog && (
                <>
                  {" "}
                  <div className="sortbar">
                    <span aria-live="polite">
                      {loading ? "Đang tải…" : error ? "" : total + " sản phẩm"}
                    </span>
                    <button
                      className="mobile"
                      aria-controls="catalog-filters"
                      aria-expanded={show}
                      onClick={() => B(!show)}
                    >
                      <SlidersHorizontal size={16} /> Bộ lọc
                    </button>
                    <select
                      aria-label="Sắp xếp"
                      value={filters.sort}
                      onChange={(e) => setFilter("sort", e.target.value)}
                    >
                      {Object.entries(sorts).map(([k, v]) => (
                        <option value={k} key={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>{" "}
                  <aside
                    id="catalog-filters"
                    aria-label="Bộ lọc sản phẩm"
                    className={show ? "facets open" : "facets"}
                  >
                    <div
                      className="categoryChoices"
                      role="radiogroup"
                      aria-label="Danh mục"
                    >
                      <b>Danh mục</b>
                      {["", ...categories, "Giảm giá"].map((c) => (
                        <label key={c}>
                          <input
                            type="radio"
                            name="category"
                            checked={
                              (filters.sort === "sale"
                                ? "Giảm giá"
                                : filters.category || "") === c
                            }
                            onChange={() =>
                              browse(
                                {
                                  ...filters,
                                  page: "1",
                                  category: c === "Giảm giá" ? "" : c,
                                  sort: c === "Giảm giá" ? "sale" : "new",
                                },
                                true,
                              )
                            }
                          />
                          {c || "Tất cả"}
                        </label>
                      ))}
                    </div>
                    <div className="facetFields">
                      <label>
                        Giá tối thiểu
                        <input
                          key={filters.min}
                          type="number"
                          min="0"
                          placeholder="Từ ₫"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                          }}
                          defaultValue={filters.min}
                          onBlur={(e) => {
                            if (e.target.value !== (filters.min || ""))
                              setFilter("min", e.target.value);
                          }}
                        />
                      </label>
                      <label>
                        Mức giá tối đa
                        <select
                          value={filters.max || ""}
                          onChange={(e) => setFilter("max", e.target.value)}
                        >
                          <option value="">Tất cả</option>
                          {[300000, 500000, 700000, 1000000].map((n) => (
                            <option key={n} value={n}>
                              {money(n)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {Object.entries({
                        size: ["sizes", "Kích thước"],
                        color: ["colors", "Màu sắc"],
                        material: ["materials", "Chất liệu"],
                        brand: ["brands", "Thương hiệu"],
                        collection: ["collections", "Bộ sưu tập"],
                      }).map(([key, [source, title]]) => (
                        <label key={key}>
                          {title}
                          <select
                            value={filters[key] || ""}
                            onChange={(e) => setFilter(key, e.target.value)}
                          >
                            <option value="">Tất cả</option>
                            {options[source]?.map((c: any) => (
                              <option key={c.name || c.material}>
                                {c.name || c.material}
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                      <button className="outlined" onClick={() => browse()}>
                        Xóa lọc
                      </button>
                    </div>
                  </aside>
                </>
              )}
              <div className="catalogResults">
                {loading ? (
                  <div
                    role="status"
                    aria-label="Đang tải sản phẩm"
                    className="cards animate-pulse skeletonGrid"
                  >
                    {[1, 2, 3, 4].map((i) => (
                      <div className="picture" key={i} />
                    ))}
                  </div>
                ) : error ? (
                  <button onClick={() => F({ ...filters })}>
                    {error} · Thử lại
                  </button>
                ) : items.length ? (
                  cards(catalog ? items : items.slice(0, 8))
                ) : (
                  <div className="emptyCatalog" role="status">
                    <ShoppingBag size={29} />
                    <h2>
                      {filters.q
                        ? "Không tìm thấy “" + filters.q + "”"
                        : filters.sort === "sale"
                          ? "Chưa có sản phẩm giảm giá"
                          : filters.category &&
                              Object.keys(filters).every((k) =>
                                ["sort", "page", "category"].includes(k),
                              )
                            ? "Danh mục " +
                              filters.category +
                              " chưa có sản phẩm"
                            : "Chưa có sản phẩm phù hợp."}
                    </h2>
                    <p>
                      Thử tìm theo mã sản phẩm hoặc xem những thiết kế khác.
                    </p>
                    <button className="outlined" onClick={() => browse()}>
                      Xem tất cả
                    </button>
                  </div>
                )}
                {catalog && !loading && !error && (
                  <div className="pages">
                    {Array.from({ length: Math.ceil(total / 12) }, (_, i) => (
                      <button
                        key={i}
                        className={page === i + 1 ? "on" : ""}
                        onClick={() =>
                          browse({ ...filters, page: String(i + 1) })
                        }
                      >
                        {i + 1}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
          {!catalog && (
            <>
              <motion.div
                className="stylist wrap"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
              >
                <div>
                  <small>NA&NA STYLIST</small>
                  <h2>Tìm phong cách phù hợp với bạn.</h2>
                  <p>
                    Khám phá sản phẩm và nhận gợi ý phối đồ theo ngân sách, sở
                    thích.
                  </p>
                  <button onClick={() => ask("")}>
                    Trò chuyện với stylist
                  </button>
                </div>
                <div>
                  {[
                    "Outfit đi chơi dưới 500k",
                    "Phối đồ phong cách tối giản",
                    "Tư vấn chọn size",
                    "Thời trang đi làm",
                  ].map((q) => (
                    <button key={q} onClick={() => ask(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              </motion.div>
              <section className="wrap">
                <div className="sectionTitle">
                  <h2>Khám phá danh mục</h2>
                  {all}
                </div>
                <div className="categories">
                  {categories.map((c) => (
                    <button key={c} onClick={() => browse({ category: c })}>
                      {categoryPhotos[c] ? (
                        <img loading="lazy" src={categoryPhotos[c]} alt="" />
                      ) : (
                        <div className="categoryEmpty">
                          {categoryPhotos[c] === null ? "Chưa có sản phẩm" : ""}
                        </div>
                      )}
                      <span>{c}</span>
                    </button>
                  ))}
                </div>
              </section>
              {!!suggest.length && (
                <section className="wrap">
                  <div className="sectionTitle">
                    <h2>Dành riêng cho bạn</h2>
                    {all}
                  </div>
                  {cards(suggest)}
                </section>
              )}
            </>
          )}
        </main>
      )}
      <footer>
        <div className="wrap">
          <div>
            {brand}
            <p>
              {options.content?.intro ||
                "Thời trang tối giản, cảm hứng từ cuộc sống hiện đại."}
            </p>
            <p>{options.content?.contact || contact.address}</p>
            <a href={"tel:" + contact.phone}>{contact.phone}</a>
            <a href={contact.shopee}>Shopee @2naclothing</a>
            <a href={contact.tiktok}>TikTok @2naclothing</a>
          </div>
          <div>
            <h3>Cửa hàng</h3>
            {categories.map((c) => (
              <button key={c} onClick={() => browse({ category: c })}>
                {c}
              </button>
            ))}
          </div>
          <div>
            <h3>Hỗ trợ</h3>
            <button onClick={() => ask("")}>Trợ lý mua sắm</button>
            <button onClick={() => P("Tra cứu đơn hàng")}>
              Tra cứu đơn hàng của bạn
            </button>
            <button onClick={() => P("Chính sách")}>Giao hàng & đổi trả</button>
            <button onClick={() => P("Quyền riêng tư")}>Quyền riêng tư</button>
          </div>
          <div>
            <h3>Khám phá</h3>
            <a href="/admin">Đăng nhập quản trị</a>
            {options.collections?.map((c: any) => (
              <button key={c.id} onClick={() => browse({ collection: c.name })}>
                {c.name}
              </button>
            ))}
            <button onClick={() => setTheme(!dark)}>
              {dark ? "Chế độ sáng" : "Chế độ tối"}
            </button>
          </div>
        </div>
        <div className="wrap">© 2026 NA&NA Clothing · Tiếng Việt · VNĐ</div>
      </footer>
      <button
        className="chat"
        onClick={() => ask("")}
        aria-label="Trợ lý thời trang"
      >
        <MessageCircleMore size={19} /> <span>Trợ lý AI</span>
      </button>
      <Dialog.Root open={!!panel} onOpenChange={(open) => !open && P("")}>
        <Dialog.Portal>
          <Dialog.Overlay className="overlay" />
          <Dialog.Content
            aria-describedby={undefined}
            className={"drawer " + (dark ? "dark" : "")}
          >
            <div className="title">
              <Dialog.Title>{panel}</Dialog.Title>
              <Dialog.Close aria-label="Đóng">
                <X />
              </Dialog.Close>
            </div>
            {panel === "Danh mục" && (
              <div className="menuList">
                {nav}
                <button onClick={() => setTheme(!dark)}>Sáng / tối</button>
              </div>
            )}
            {panel === "Tra cứu đơn hàng" && <Lookup receipt={receipt} />}
            {panel === "Quyền riêng tư" && (
              <p className="whitespace-pre-line">
                {options.content?.privacy ||
                  "Cửa hàng lưu thông tin tài khoản, địa chỉ, đơn hàng và lịch sử tư vấn để phục vụ mua sắm. Khi bật OpenAI, nội dung tư vấn được gửi đến dịch vụ này. Không nhập mật khẩu hoặc thông tin thanh toán vào khung trò chuyện. Liên hệ cửa hàng để yêu cầu chỉnh sửa thông tin."}
              </p>
            )}
            {panel === "Chính sách" && options.content?.policy && (
              <p className="whitespace-pre-line">{options.content.policy}</p>
            )}
            {panel === "Chính sách" && !options.content?.policy && (
              <p>
                Phí giao hàng hiển thị trước khi xác nhận. Bạn có thể hủy đơn
                COD đang chờ xử lý hoặc gửi yêu cầu trả hàng sau khi nhận trong
                mục Tài khoản. Với đơn khách, hãy liên hệ @2naclothing kèm mã
                đơn.
              </p>
            )}
            {panel === "Tìm kiếm" && (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  browse({
                    ...(catalog ? filters : {}),
                    q: query.trim(),
                    page: "1",
                  });
                }}
              >
                <input
                  autoFocus
                  aria-label="Tên sản phẩm hoặc mã SKU"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  placeholder="Váy đi tiệc dưới 500k"
                />
                <button className="solid">Tìm sản phẩm</button>
                <VisualSearch />
              </form>
            )}
            {panel === "Yêu thích" &&
              (likes.length ? (
                likes.map((item) => (
                  <div className="wishRow" key={item.id}>
                    {mini(item)}
                    <button
                      aria-label={"Bỏ yêu thích " + item.name}
                      onClick={() => like(item)}
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                ))
              ) : (
                <div className="stack">
                  Chưa có sản phẩm yêu thích.
                  <button className="solid" onClick={() => browse()}>
                    Khám phá sản phẩm
                  </button>
                </div>
              ))}
            {panel === "Tài khoản" && (
              <Account
                key={user?.id || "guest"}
                {...{ user, account, run, note, google: options.google }}
              />
            )}
            {panel === "Chi tiết sản phẩm" && !initialProduct && productView}
            {panel === "Giỏ hàng" &&
              (cart.length ? (
                <div className="stack">
                  {cart.map((l, i) => (
                    <div className="cartline" key={l.variantId}>
                      <img src={photo(l.p)} alt="" />
                      <div>
                        <b>{l.p.name}</b>
                        {invalidLine(l) && (
                          <p role="alert">
                            Không đủ tồn kho. Hãy giảm số lượng hoặc xóa sản
                            phẩm.
                          </p>
                        )}
                        <p>{money(l.p.sale ?? l.p.price)}</p>
                        <select
                          aria-label={"Màu và cỡ của " + l.p.name}
                          value={l.variantId}
                          onChange={(e) =>
                            update(
                              cart.map((a) =>
                                a === l
                                  ? { ...a, variantId: e.target.value }
                                  : a,
                              ),
                            )
                          }
                        >
                          {l.p.productVariantList.map((a) => (
                            <option key={a.id} value={a.id} disabled={!a.stock}>
                              {a.color.name} / {a.size.name}
                            </option>
                          ))}
                        </select>
                        <div className="row">
                          {[-1, 1].map((n) => (
                            <button
                              key={n}
                              disabled={
                                checkingCart ||
                                (n === 1 &&
                                  invalidLine({
                                    ...l,
                                    quantity: l.quantity + 1,
                                  }))
                              }
                              onClick={() =>
                                update(
                                  cart.map((a) =>
                                    a === l
                                      ? { ...a, quantity: a.quantity + n }
                                      : a,
                                  ),
                                )
                              }
                            >
                              {n === -1 ? "−" : "+"}
                            </button>
                          ))}
                          <span>SL {l.quantity}</span>
                          <button
                            aria-label="Xóa"
                            onClick={() =>
                              update(cart.filter((_, j) => i !== j))
                            }
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                  {checkingCart && (
                    <span role="status">Đang kiểm tra tồn kho…</span>
                  )}
                  {cartFailure && (
                    <button onClick={() => tickStock((x) => x + 1)}>
                      {cartFailure}
                    </button>
                  )}
                  <b>Tạm tính {money(cartTotal)}</b>
                  {options.freeFrom > 0 && (
                    <div className="shipMeter">
                      <Truck size={18} />
                      <span>
                        {cartTotal >= options.freeFrom
                          ? "Đơn hàng được miễn phí vận chuyển"
                          : "Mua thêm " +
                            money(options.freeFrom - cartTotal) +
                            " để miễn phí vận chuyển"}
                      </span>
                      <progress
                        aria-label="Tiến độ miễn phí vận chuyển"
                        max={options.freeFrom}
                        value={Math.min(cartTotal, options.freeFrom)}
                      />
                    </div>
                  )}
                  <button
                    className="solid"
                    disabled={
                      checkingCart || !!cartFailure || cart.some(invalidLine)
                    }
                    onClick={() => startPayment(cart, false)}
                  >
                    Thanh toán <ArrowRight />
                  </button>
                </div>
              ) : (
                <div className="stack">
                  <p>Giỏ hàng đang trống.</p>
                  <button className="solid" onClick={() => browse()}>
                    Khám phá sản phẩm
                  </button>
                </div>
              ))}
            {panel === "Thanh toán" && (
              <form
                className="stack"
                onSubmit={(e) => {
                  const data = form(e);
                  if (busy || !quote) return;
                  H(true);
                  run(async () => {
                    const payload = {
                      ...data,
                      items: lines(checkout),
                      code,
                      direct: !!direct.length,
                      expectedTotal: quote.total,
                      expectedLines: quote.lines.map(
                        ({ variantId, price, quantity }: any) => ({
                          variantId,
                          price,
                          quantity,
                        }),
                      ),
                    };
                    const fingerprint = Array.from(
                      new Uint8Array(
                        await crypto.subtle.digest(
                          "SHA-256",
                          new TextEncoder().encode(JSON.stringify(payload)),
                        ),
                      ),
                    ).join(".");
                    const requestKey =
                      sessionStorage.getItem(fingerprint) ||
                      crypto.randomUUID();
                    sessionStorage.setItem(fingerprint, requestKey);
                    const r = await api("orders", {
                      ...payload,
                      requestKey,
                    }).catch(async (err) => {
                      if (err.status === 400) await calculate();
                      throw err;
                    });
                    sessionStorage.removeItem(fingerprint);
                    if (!direct.length) {
                      C([]);
                      localStorage.removeItem("cart");
                    }
                    buy([]);
                    J({ ...r, email: data.email, phone: data.phone });
                    P("Đã nhận đơn");
                    try {
                      localStorage.setItem("stockUpdated", String(Date.now()));
                    } catch {}
                    tickStock((x) => x + 1);
                    if (p) run(() => reloadProduct(p.id));
                    F({ ...filters });
                    if (r.url) location.assign(r.url);
                  }).finally(() => H(false));
                }}
              >
                {checkout.map((l) => {
                  const entry = quote?.lines.find(
                    (a: any) => a.variantId === l.variantId,
                  );
                  const variant = l.p.productVariantList.find(
                    (v) => v.id === l.variantId,
                  );
                  return (
                    <div className="orderPreview" key={l.variantId}>
                      <img src={photo(l.p)} alt="" />
                      <span>
                        {entry?.title ||
                          [
                            l.p.name,
                            variant?.color.name,
                            variant?.size.name,
                          ].join(" · ")}
                        <br />
                        Số lượng {l.quantity}
                      </span>
                      <b>{entry && money(entry.price * l.quantity)}</b>
                    </div>
                  );
                })}
                {user?.addressList.length > 0 && (
                  <select
                    aria-label="Địa chỉ đã lưu"
                    onChange={(e) => {
                      const a = user.addressList.find(
                        (a: any) => a.id === e.target.value,
                      );
                      if (a)
                        for (const k of ["name", "phone", "line"])
                          (
                            e.currentTarget.form!.elements.namedItem(
                              k,
                            ) as HTMLInputElement
                          ).value = a[k];
                    }}
                  >
                    <option value="">Địa chỉ đã lưu</option>
                    {user.addressList.map((a: any) => (
                      <option value={a.id} key={a.id}>
                        {a.line}
                      </option>
                    ))}
                  </select>
                )}
                <label htmlFor="checkout-name">Họ tên</label>
                <input
                  id="checkout-name"
                  name="name"
                  required
                  placeholder="Họ tên"
                  defaultValue={user?.name}
                />
                <label htmlFor="checkout-email">Email</label>
                <input
                  id="checkout-email"
                  name="email"
                  type="email"
                  required
                  placeholder="Email"
                  defaultValue={user?.email}
                />
                <label htmlFor="checkout-phone">Số điện thoại</label>
                <input
                  id="checkout-phone"
                  name="phone"
                  required
                  pattern="0[0-9]{9}"
                  defaultValue={user?.phone || ""}
                  autoComplete="tel"
                  inputMode="tel"
                  placeholder="Số điện thoại"
                />
                <label htmlFor="checkout-line">Địa chỉ giao hàng đầy đủ</label>
                <input
                  id="checkout-line"
                  name="line"
                  required
                  placeholder="Địa chỉ giao hàng đầy đủ"
                />
                <label htmlFor="payment">Phương thức thanh toán</label>
                <select id="payment" name="method" required>
                  {methods.map((m) => (
                    <option key={m} value={m}>
                      {m === "COD" ? "Thanh toán khi nhận hàng" : m}
                    </option>
                  ))}
                </select>
                <div className="row">
                  <input
                    disabled={busy}
                    placeholder="Mã giảm giá"
                    aria-label="Mã giảm giá"
                    value={code}
                    onChange={(e) => {
                      quoteRequest.current++;
                      setIsQuoting(false);
                      setQuoteError("");
                      K(e.target.value);
                      Q(null);
                    }}
                  />
                  <button
                    type="button"
                    disabled={isQuoting || busy}
                    onClick={() => calculate()}
                  >
                    Tính lại
                  </button>
                </div>
                {isQuoting && <p role="status">Đang tính tổng đơn…</p>}
                {quoteError && (
                  <div role="alert">
                    {quoteError}{" "}
                    {code && (
                      <button
                        type="button"
                        className="underline"
                        onClick={() => {
                          K("");
                          void calculate(checkout, "");
                        }}
                      >
                        Bỏ mã giảm giá
                      </button>
                    )}
                  </div>
                )}
                {!quote && !quoteError && !isQuoting && (
                  <p>Chọn “Tính lại” để cập nhật tổng tiền.</p>
                )}
                {quote && (
                  <>
                    <p>
                      Giao hàng {money(quote.shipping)} · Giảm{" "}
                      {money(quote.discount)}
                    </p>
                    <b>Tổng {money(quote.total)}</b>
                  </>
                )}
                <button className="solid" disabled={!quote || busy}>
                  {busy ? "Đang xử lý…" : "Xác nhận đặt hàng"}
                </button>
                <button type="button" onClick={() => P("Giỏ hàng")}>
                  Về giỏ hàng
                </button>
              </form>
            )}
            {panel === "Đã nhận đơn" && (
              <div className="stack">
                <h2>#{receipt.id}</h2>
                <button
                  className="outlined"
                  onClick={() =>
                    run(async () => {
                      await navigator.clipboard.writeText(receipt.id);
                      note("Đã sao chép mã đơn");
                    })
                  }
                >
                  Sao chép mã đơn
                </button>
                <button onClick={() => P("Tra cứu đơn hàng")}>
                  Tra cứu đơn hàng
                </button>
                <b>{money(receipt.total)}</b>
                <p>
                  {receipt.warning ||
                    (receipt.sent
                      ? "Đã gửi email xác nhận."
                      : "Chưa gửi được email. Hãy lưu mã đơn này.")}
                </p>
                <button className="solid" onClick={() => P("")}>
                  Tiếp tục mua sắm
                </button>
              </div>
            )}
            {panel === "Trợ lý thời trang" && (
              <>
                <div className="stylistIntro">
                  <span>NA&NA STYLIST</span>
                  <h3>Bạn muốn mặc gì hôm nay?</h3>
                  <p>
                    {options.ai
                      ? "Trợ lý NA&NA có thể sử dụng OpenAI. Tránh gửi thông tin nhạy cảm."
                      : "Mình có thể tìm mẫu theo yêu cầu, so sánh giá và giúp bạn chọn cỡ theo số đo."}
                  </p>
                </div>
                <div className="stack conversation">
                  <div className="quickQuestions">
                    {[
                      "Áo dài dưới 700k",
                      "Gợi ý set bộ đi làm",
                      "Tư vấn size",
                      "Phí ship bao nhiêu?",
                      "Có được kiểm hàng không?",
                      "Địa chỉ shop",
                    ].map((q) => (
                      <button
                        className="outlined"
                        key={q}
                        disabled={busy}
                        onClick={() => send(q)}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                  {messages.map((m, i) => (
                    <div key={i} className={"bubble " + m.role}>
                      <p
                        style={{
                          whiteSpace: "pre-line",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {m.body}
                      </p>
                      {m.role === "assistant" && m.mode && (
                        <small>{m.mode}</small>
                      )}
                      {m.items?.map(mini)}{" "}
                      {m.retry && (
                        <button
                          className="outlined"
                          disabled={busy}
                          onClick={() => send(m.retry)}
                        >
                          Gửi lại
                        </button>
                      )}
                    </div>
                  ))}
                  {busy && <p role="status">Đang tìm mẫu phù hợp…</p>}
                  {messages.length > 0 && !busy && (
                    <div className="stack">
                      {messages.at(-1)?.suggestions?.length > 0 && (
                        <div className="quickQuestions">
                          {messages.at(-1).suggestions.map((text: string) => (
                            <button
                              className="outlined"
                              key={text}
                              onClick={() => send(text)}
                            >
                              {text}
                            </button>
                          ))}
                        </div>
                      )}
                      {messages.at(-1)?.items?.length > 0 &&
                        !messages.at(-1)?.suggestions?.length && (
                          <button
                            className="outlined"
                            onClick={() => send("Có mẫu nào rẻ hơn không?")}
                          >
                            Xem mẫu rẻ hơn
                          </button>
                        )}
                      <button
                        className="outlined"
                        onClick={() => {
                          Z("");
                          G([]);
                          Y("");
                        }}
                      >
                        Bắt đầu tư vấn mới
                      </button>
                    </div>
                  )}
                  <div ref={end} style={{ scrollMarginBottom: 110 }} />
                </div>
                <form
                  className="compose"
                  onSubmit={(e) => {
                    e.preventDefault();
                    send();
                  }}
                >
                  <input
                    required
                    maxLength={500}
                    placeholder="Bạn đang tìm gì?"
                    aria-label="Câu hỏi cho trợ lý"
                    value={message}
                    onChange={(e) => Y(e.target.value)}
                  />
                  <button disabled={busy || !message.trim()} aria-label="Gửi">
                    <Send />
                  </button>
                </form>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </div>
  );
}
