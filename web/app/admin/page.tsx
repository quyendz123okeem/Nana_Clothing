"use client";
import { smallPhotos } from "../../../api/small-photos";
import { groups as sections } from "../../../api/groups";
import { useEffect, useRef, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { exportProducts, importProducts } from "./excel";
import Papa from "papaparse";
import { StockEditor } from "./stock";
import AdminLogin from "./login";
import { auth, session, api, money, form } from "../lib";
import { RecordDetails, recordTitle, statusText } from "./details";
import "./admin.css";
const titles: Record<string, string> = {
  product: "Sản phẩm",
  productVariant: "Biến thể",
  productImage: "Hình ảnh",
  category: "Danh mục",
  size: "Kích cỡ",
  color: "Màu",
  brand: "Thương hiệu",
  collection: "Bộ sưu tập",
  collectionProduct: "Gán bộ sưu tập",
  order: "Đơn hàng",
  shipment: "Vận đơn",
  payment: "Thanh toán",
  paymentTransaction: "Giao dịch",
  inventoryTransaction: "Nhập xuất kho",
  return: "Đổi trả",
  banner: "Banner",
  review: "Đánh giá",
  coupon: "Mã giảm giá",
  auditLog: "Nhật ký",
  role: "Vai trò",
  userRole: "Phân quyền",
  user: "Tài khoản",
  setting: "Cấu hình",
  home: "Tổng quan",
};
const fields: Record<string, string> = {
  product: "name description price sale material categoryId brandId deleted",
  productVariant: "sku productId sizeId colorId stock",
  productImage: "url productId",
  category: "name",
  size: "name guide",
  color: "name",
  brand: "name",
  collection: "name",
  collectionProduct: "collectionId productId",
  banner: "title href url",
  coupon: "code percent expires active",
  setting: "name value",
  userRole: "userId roleId",
};
const labels: Record<string, string> = {
  name: "Tên",
  description: "Mô tả",
  price: "Giá bán",
  sale: "Giá ưu đãi",
  material: "Chất liệu",
  categoryId: "ID danh mục",
  brandId: "ID thương hiệu",
  productId: "ID sản phẩm",
  sizeId: "ID cỡ",
  colorId: "ID màu",
  stock: "Tồn kho",
  guide: "Số đo",
  expires: "Hết hạn (ISO)",
  active: "Kích hoạt",
  deleted: "Ẩn",
  percent: "Phần trăm",
  code: "Mã",
  value: "Giá trị",
  title: "Tiêu đề",
};
function cast(key: string, row: any) {
  const out: any = {};
  for (const k of fields[key].split(" "))
    out[k] = ["price", "sale", "stock", "percent"].includes(k)
      ? k === "sale" && !row[k]
        ? null
        : Number(row[k])
      : ["active", "deleted"].includes(k)
        ? String(row[k]) === "true"
        : row[k] || undefined;
  return out;
}

const sameGroup = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
type Draft = {
  id: string;
  name: string | null;
  category: string;
  raw_price: string | null;
  urls: string[];
};
type Group = { id: string; name: string; _count: { productList: number } };

function Photos({ urls, name }: { urls: string[]; name: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  if (!urls.length) return <span className="noPhoto">Chưa có ảnh</span>;
  return (
    <>
      <button
        className="productThumb"
        aria-label={`Xem ${urls.length} ảnh của ${name}`}
        onClick={() => {
          setIndex(0);
          dialog.current?.showModal();
        }}
      >
        <img loading="lazy" src={urls[0]} alt={name} />
        <span>{urls.length} ảnh</span>
      </button>
      <dialog
        ref={dialog}
        className="photoViewer"
        aria-label={name}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft")
            setIndex((index + urls.length - 1) % urls.length);
          if (e.key === "ArrowRight") setIndex((index + 1) % urls.length);
        }}
      >
        <div>
          <strong>
            {name} · {index + 1}/{urls.length}
          </strong>
          <button onClick={() => dialog.current?.close()}>Đóng</button>
        </div>
        <img
          src={urls[index]}
          className={smallPhotos.has(urls[index]) ? "smallSource" : undefined}
          alt={name}
          loading="lazy"
        />
        {smallPhotos.has(urls[index]) && (
          <p role="status">
            Ảnh gốc nhỏ. Nên bổ sung ảnh dọc rộng ít nhất 1.000 px.
          </p>
        )}
        {urls.length > 1 && (
          <div className="photoStrip">
            {urls.map((url, i) => (
              <button
                key={i}
                aria-pressed={index === i}
                onClick={() => setIndex(i)}
              >
                <img src={url} alt={`Ảnh ${i + 1}`} loading="lazy" />
              </button>
            ))}
          </div>
        )}
      </dialog>
    </>
  );
}
type ProductInfo = {
  material: string;
  description: string;
  brand: { name: string };
  deleted: boolean;
  sale: number | null;
  collectionProductList: { collection: { name: string } }[];
  productVariantList: {
    color: { name: string };
    size: { name: string };
    stock: number;
  }[];
};

function ProductDetails({ product }: { product: ProductInfo }) {
  const variants = product.productVariantList;
  const total = variants.reduce((sum, v) => sum + v.stock, 0);
  const colors = [...new Set(variants.map((v) => v.color.name))];
  const collections = product.collectionProductList.map(
    (c) => c.collection.name,
  );
  return (
    <details className="productDetails">
      <summary>Chi tiết</summary>
      <dl>
        <dt>Thương hiệu</dt>
        <dd>{product.brand.name}</dd>
        <dt>Chất liệu</dt>
        <dd>{product.material}</dd>
        {product.sale != null && (
          <>
            <dt>Giá ưu đãi</dt>
            <dd>{money(product.sale)}</dd>
          </>
        )}
        {collections.length > 0 && (
          <>
            <dt>Bộ sưu tập</dt>
            <dd>{collections.join(", ")}</dd>
          </>
        )}
        <dt>Trạng thái</dt>
        <dd>
          {product.deleted
            ? "Đã ẩn"
            : !variants.length
              ? "Chưa thiết lập màu và size"
              : total > 0
                ? "Còn hàng"
                : "Hết hàng"}
        </dd>
        <dt>Tồn kho</dt>
        <dd>{variants.length ? total + " sản phẩm" : "Chưa nhập"}</dd>
        {product.description && (
          <>
            <dt>Mô tả</dt>
            <dd>{product.description}</dd>
          </>
        )}
      </dl>
      {colors.map((color) => (
        <div className="stockByColor" key={color}>
          <strong>{color}</strong>
          {["S", "M", "L", "XL", "2XL"].map((size) => {
            const variant = variants.find(
              (v) => v.color.name === color && v.size.name === size,
            );
            return (
              variant && (
                <span key={size}>
                  {size} · {variant.stock}
                </span>
              )
            );
          })}
        </div>
      ))}
    </details>
  );
}
export default function Admin() {
  const [stockProduct, setStockProduct] = useState<any>();
  const [section, setSection] = useState(sections[0]);
  const [catalog, setCatalog] = useState<{ groups: Group[]; drafts: Draft[] }>({
    groups: [],
    drafts: [],
  });
  const request = useRef(0);
  const [gate, setGate] = useState<string | null>(null);
  const [refs, setRefs] = useState<Record<string, any[]>>({});
  const [data, D] = useState<any>(),
    [rows, R] = useState<any[]>([]),
    [key, K] = useState("home"),
    [edit, E] = useState<any>(),
    [msg, M] = useState(""),
    [page, P] = useState(1),
    [q, Q] = useState(""),
    [period, T] = useState(10),
    [admin, A] = useState(false),
    [superuser, S] = useState(false);
  async function run(fn: () => Promise<any>) {
    M("Đang xử lý…");
    try {
      M((await fn()) || "");
    } catch (e: any) {
      if (e.status === 401 || (!data && e.status === 403)) {
        D(undefined);
        R([]);
        setGate(e.message);
      } else M(e.message);
    }
  }
  async function load() {
    const version = ++request.current;
    let categoryId = "";
    if (key === "product") {
      const result = await api("admin/product-groups");
      if (request.current !== version) return;
      setCatalog(result);
      categoryId =
        result.groups.find((g: Group) => sameGroup(g.name, section))?.id || "";
    }
    if (fields[key]) setRefs(await api("admin/options"));
    if (key === "home") {
      if (!auth()) {
        setGate("");
        return;
      }
      const u = await api("users/me");
      if (
        !u.roles.some((r: string) =>
          ["Staff", "Admin", "Super Admin"].includes(r),
        )
      ) {
        setGate(
          "Tài khoản hiện tại không có quyền quản trị. Vui lòng đăng nhập bằng tài khoản nhân viên.",
        );
        return;
      }
      A(u.roles.some((r: string) => r.includes("Admin")));
      S(u.roles.includes("Super Admin"));
      D(await api("admin/dashboard"));
      setGate(null);
    } else {
      const params = new URLSearchParams({ page: String(page), q });
      if (categoryId) params.set("categoryId", categoryId);
      const result =
        key === "product" && section && !categoryId
          ? []
          : await api("admin/data/" + key + "?" + params);
      if (version === request.current) R(result);
    }
  }
  useEffect(() => {
    E(null);
    R([]);
    run(load);
  }, [key, page, q, section]);
  if (!data && gate !== null)
    return (
      <AdminLogin
        message={gate}
        ready={async () => {
          location.replace("/admin");
        }}
      />
    );
  if (!data)
    return (
      <main className="p-12">
        <a href="/">← Cửa hàng</a>
        <p>{msg || "Đang tải…"}</p>
        {msg && msg !== "Đang xử lý…" && (
          <button onClick={() => location.reload()}>Thử lại</button>
        )}
      </main>
    );
  const orders = data.orders,
    paid = orders.filter((o: any) => o.paymentList?.status === "PAID");
  const groups: Record<string, number> = {},
    methods: Record<string, number> = {};
  for (const o of orders) {
    const date = o.createdAt.slice(0, period),
      method = o.paymentList?.method || "—";
    methods[method] = (methods[method] || 0) + 1;
    if (o.paymentList?.status === "PAID")
      groups[date] = (groups[date] || 0) + o.total;
  }
  async function save(body: any) {
    await api("admin/data/" + key, body);
    E(null);
    await load();
    return "Đã lưu";
  }
  const writable = data.writable.includes(key);
  const groupFor = (name: string) =>
    catalog.groups.find((g) => sameGroup(g.name, name));
  const drafts = catalog.drafts.filter(
    (d) =>
      section &&
      sameGroup(d.category, section) &&
      (d.id + " " + (d.name || ""))
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const table = (list: any[]) => (
    <div className="scroll">
      <table className={key === "product" ? "productTable" : "recordTable"}>
        <thead>
          <tr>
            {key === "product" && <th>Ảnh</th>}
            <th>{key === "product" ? "Sản phẩm" : "Bản ghi"}</th>
            <th>Thông tin</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.id}>
              {key === "product" && (
                <td>
                  <Photos
                    urls={r.productImageList.map((i: { url: string }) => i.url)}
                    name={r.name}
                  />
                </td>
              )}
              <td>
                {recordTitle(key, r, titles)}
                <br />
                <small>
                  {r.id}
                  {key === "product" && " · " + r.category.name}
                </small>
              </td>
              <td>
                {r.total && money(r.total)} {r.price && money(r.price)}{" "}
                {r.stock != null && "Tồn kho " + r.stock} {statusText(r.status)}
                {key === "product" ? (
                  <>
                    <small>
                      {r.productVariantList.length
                        ? "Tồn kho: " +
                          r.productVariantList.reduce(
                            (n: number, v: { stock: number }) => n + v.stock,
                            0,
                          )
                        : "Chưa nhập kho"}
                    </small>
                    {smallPhotos.has(r.productImageList[0]?.url) && (
                      <small className="photoWarning">Cần ảnh rõ hơn</small>
                    )}
                    <ProductDetails product={r} />
                  </>
                ) : (
                  <RecordDetails kind={key} row={r} titles={titles} />
                )}
              </td>
              <td>
                {key === "product" &&
                  !r.deleted &&
                  data.writable.includes("productVariant") && (
                    <button
                      className="stockLink"
                      onClick={() => setStockProduct(r)}
                    >
                      Màu, size & tồn kho
                    </button>
                  )}
                {writable && fields[key] && key !== "userRole" && (
                  <button
                    onClick={() => {
                      E(r);
                      window.scrollTo(0, 0);
                    }}
                  >
                    Sửa
                  </button>
                )}
                {writable && key === "product" && (
                  <button
                    onClick={() =>
                      run(
                        async () => (await api("admin/ai", { id: r.id })).text,
                      )
                    }
                  >
                    AI & lập chỉ mục
                  </button>
                )}
                {writable &&
                  (fields[key] || key === "review") &&
                  !["setting", "productVariant"].includes(key) && (
                    <button
                      onClick={() =>
                        confirm("Xóa bản ghi này?") &&
                        run(async () => {
                          await api(
                            "admin/data/" + key + "/" + r.id,
                            undefined,
                            "DELETE",
                          );
                          await load();
                          return "Đã xóa";
                        })
                      }
                    >
                      Xóa
                    </button>
                  )}
                {admin &&
                  key === "payment" &&
                  r.method !== "COD" &&
                  ["PENDING", "FAILED", "EXPIRED", "REFUND_PENDING"].includes(
                    r.status,
                  ) && (
                    <button
                      onClick={() =>
                        run(async () => {
                          const s = await api("admin/reconcile/" + r.id, {});
                          await load();
                          return s.status;
                        })
                      }
                    >
                      Đối soát
                    </button>
                  )}
                {admin &&
                  ((key === "return" &&
                    r.status === "RECEIVED" &&
                    r.order.paymentList?.status === "PAID") ||
                    (key === "payment" && r.status === "REVIEW")) && (
                    <button
                      onClick={() =>
                        run(async () => {
                          const p = key === "return" ? r.order.paymentList : r;
                          const manual = ["COD", "PayOS"].includes(p.method);
                          if (
                            !confirm(
                              (manual
                                ? "Xác nhận đã hoàn ngoài hệ thống "
                                : "Gửi yêu cầu hoàn ") +
                                money(p.amount) +
                                " cho đơn " +
                                p.orderId +
                                "?",
                            )
                          )
                            return;
                          const receipt = manual
                            ? prompt("Mã chứng từ hoàn tiền thực tế")
                            : "";
                          if (manual && !receipt) return;
                          await api("admin/refund/" + p.id, {
                            receipt,
                            amount: p.amount,
                          });
                          await load();
                          return "Đã ghi nhận hoàn tiền";
                        })
                      }
                    >
                      {["COD", "PayOS"].includes(
                        (key === "return" ? r.order.paymentList : r).method,
                      )
                        ? "Ghi nhận hoàn ngoài hệ thống"
                        : "Hoàn qua cổng"}
                    </button>
                  )}
                {writable && key === "return" && r.status === "APPROVED" && (
                  <button
                    onClick={() => {
                      if (confirm("Xác nhận đã nhận lại hàng?"))
                        run(() =>
                          save({
                            id: r.id,
                            status: "RECEIVED",
                            restock: confirm("Hàng đủ điều kiện nhập lại kho?"),
                          }),
                        );
                    }}
                  >
                    Nhận hàng trả
                  </button>
                )}
                {writable &&
                  key === "order" &&
                  ["PENDING", "CONFIRMED", "SHIPPED"].includes(r.status) && (
                    <button
                      onClick={() =>
                        run(() =>
                          save({
                            id: r.id,
                            ...(r.status === "CONFIRMED"
                              ? {
                                  carrier: prompt("Đơn vị giao hàng"),
                                  tracking: prompt("Mã vận đơn"),
                                }
                              : {}),
                            status: ["CONFIRMED", "SHIPPED", "DELIVERED"][
                              ["PENDING", "CONFIRMED", "SHIPPED"].indexOf(
                                r.status,
                              )
                            ],
                          }),
                        )
                      }
                    >
                      {
                        ["Xác nhận", "Giao vận", "Đã giao và thu tiền"][
                          ["PENDING", "CONFIRMED", "SHIPPED"].indexOf(r.status)
                        ]
                      }
                    </button>
                  )}
                {writable &&
                  key === "return" &&
                  r.status === "REQUESTED" &&
                  ["APPROVED", "REJECTED"].map((status) => (
                    <button
                      key={status}
                      onClick={() => run(() => save({ id: r.id, status }))}
                    >
                      {status}
                    </button>
                  ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <main className="manage">
      {stockProduct && (
        <StockEditor
          product={stockProduct}
          colors={refs.colorId || []}
          canCreate={data.writable.includes("color")}
          close={() => setStockProduct(undefined)}
          saved={(total) => {
            setStockProduct(undefined);
            run(async () => {
              await load();
              return "Đã lưu tồn kho · " + total + " sản phẩm";
            });
          }}
        />
      )}
      <aside>
        <a href="/">← NA&NA</a>
        <button
          onClick={() =>
            run(async () => {
              await api("auth/logout", {});
              session();
              location.replace("/admin");
            })
          }
        >
          Đăng xuất
        </button>
        {["home", ...data.modules].map((k) => (
          <button
            className={k === key ? "selected" : ""}
            key={k}
            onClick={() => {
              P(1);
              Q("");
              if (key !== k) R([]);
              K(k);
            }}
          >
            {titles[k]}
          </button>
        ))}
      </aside>
      <div className="workspace">
        <h2>{titles[key]}</h2>
        <p role="status">{msg}</p>
        {key === "home" ? (
          <>
            <button
              onClick={() =>
                run(async () => (await api("admin/report", {})).text)
              }
            >
              Phân tích 30 ngày và gợi ý nhập kho
            </button>
            {superuser && data.matrix && (
              <details>
                <summary>Quyền chỉnh sửa theo vai trò</summary>
                {["Admin", "Staff"].map((role) => (
                  <form
                    key={role}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const keys = new FormData(e.currentTarget).getAll("keys");
                      run(async () => {
                        await api("admin/permissions", { role, keys });
                        await load();
                        return "Đã lưu quyền " + role;
                      });
                    }}
                  >
                    <strong>{role}</strong>
                    <div className="row">
                      {data.editable.map((k: string) => (
                        <label key={k}>
                          <input
                            type="checkbox"
                            name="keys"
                            value={k}
                            defaultChecked={data.matrix[role].includes(k)}
                          />
                          {titles[k]}
                        </label>
                      ))}
                    </div>
                    <button>Lưu quyền {role}</button>
                  </form>
                ))}
              </details>
            )}
            <div className="metrics">
              {Object.entries({
                "Doanh thu": money(
                  paid.reduce((n: number, o: any) => n + o.total, 0),
                ),
                "Đơn hàng": orders.length,
                "Khách hàng": data.customers,
                "Sản phẩm": data.products,
              }).map(([k, v]) => (
                <div key={k}>
                  {k}
                  <strong>{String(v)}</strong>
                </div>
              ))}
            </div>
            <h3>
              Doanh thu theo{" "}
              <select onChange={(e) => T(Number(e.target.value))}>
                <option value="10">ngày</option>
                <option value="7">tháng</option>
                <option value="4">năm</option>
              </select>
            </h3>
            <ResponsiveContainer width="100%" height={240}>
              <LineChart
                data={Object.entries(groups)
                  .reverse()
                  .map(([date, value]) => ({ date, value }))}
              >
                <XAxis dataKey="date" />
                <YAxis width={85} />
                <Tooltip />
                <Line dataKey="value" stroke="#a04b5f" strokeWidth={3} />
              </LineChart>
            </ResponsiveContainer>
            <h3>Phương thức thanh toán</h3>
            {Object.entries(methods).map(([m, n]) => (
              <p key={m}>
                {m} · {n} đơn
              </p>
            ))}
            <h3>Bán chạy</h3>
            {data.top.map((r: any) => (
              <p key={r.title}>
                {r.title} × {r._sum.quantity}
              </p>
            ))}
            <h3>Sắp hết hàng ({data.low.length})</h3>
            {data.low.map((v: any) => (
              <p key={v.id}>
                {v.sku} · {v.stock}
              </p>
            ))}
            <h3>Đơn gần đây</h3>
            {table(orders.slice(0, 5))}
          </>
        ) : (
          <>
            {key === "product" && (
              <div
                className="productGroups"
                role="group"
                aria-label="Nhóm sản phẩm"
              >
                {[...sections, ""].map((name) => (
                  <button
                    key={name}
                    aria-pressed={section === name}
                    onClick={() => {
                      setSection(name);
                      P(1);
                      Q("");
                    }}
                  >
                    {name || "Tất cả"}
                  </button>
                ))}
              </div>
            )}
            <div className={key === "product" ? "row productTools" : "row"}>
              <form
                key={key + section}
                onSubmit={(e) => {
                  Q(form(e).q);
                  P(1);
                }}
              >
                <input name="q" placeholder="Tìm kiếm" />
                <button>Tìm</button>
              </form>
              {writable && fields[key] && (
                <button
                  onClick={() =>
                    E(
                      key === "product"
                        ? { categoryId: groupFor(section)?.id }
                        : {},
                    )
                  }
                >
                  + Thêm
                </button>
              )}
              {key === "product" && (
                <>
                  <button
                    onClick={() => {
                      const a = document.createElement("a");
                      a.href = URL.createObjectURL(
                        new Blob([
                          "\uFEFF",
                          Papa.unparse(
                            rows.map((r) => ({ id: r.id, ...cast(key, r) })),
                            { escapeFormulae: true },
                          ),
                        ]),
                      );
                      a.download = "san-pham.csv";
                      a.click();
                      URL.revokeObjectURL(a.href);
                    }}
                  >
                    Xuất CSV trang này
                  </button>
                  <button onClick={() => run(exportProducts)}>
                    Xuất Excel toàn bộ
                  </button>
                  {writable && (
                    <label>
                      Nhập CSV / Excel
                      <input
                        type="file"
                        accept=".csv,.xlsx"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f)
                            run(async () => {
                              const csv = /\.xlsx$/i.test(f.name)
                                ? { data: await importProducts(f), errors: [] }
                                : Papa.parse<any>(await f.text(), {
                                    header: true,
                                    skipEmptyLines: true,
                                  });
                              if (csv.errors.length)
                                throw Error("CSV không hợp lệ");
                              await api(
                                "admin/import",
                                csv.data.map((r: any) => ({
                                  id: r.id || undefined,
                                  ...cast(key, r),
                                })),
                              );
                              await load();
                              return "Đã nhập " + csv.data.length + " dòng";
                            });
                        }}
                      />
                    </label>
                  )}
                </>
              )}
            </div>
            {edit && fields[key] && (
              <form
                key={edit.id || "new"}
                className="editor"
                onSubmit={(e) => {
                  const d = form(e);
                  run(() =>
                    save({
                      id: edit.id,
                      updatedAt: edit.updatedAt,
                      ...cast(key, d),
                    }),
                  );
                }}
              >
                {fields[key].split(" ").map((k) => (
                  <label key={k}>
                    {labels[k] || k}
                    {key === "setting" && k === "name" ? (
                      <select required name={k} defaultValue={edit[k] || ""}>
                        {Object.entries({
                          intro: "Giới thiệu",
                          policy: "Giao hàng và đổi trả",
                          contact: "Liên hệ",
                          privacy: "Quyền riêng tư",
                          shipping: "Phí giao hàng",
                          freeFrom: "Ngưỡng miễn phí",
                        }).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    ) : key === "setting" && k === "value" ? (
                      <textarea
                        name={k}
                        rows={4}
                        required
                        defaultValue={edit.value}
                      />
                    ) : refs[k] ? (
                      <select required name={k} defaultValue={edit[k] || ""}>
                        <option value="">Chọn {labels[k] || k}</option>
                        {refs[k].map((item) => (
                          <option value={item.id} key={item.id}>
                            {item.name} {item.email || ""}
                          </option>
                        ))}
                      </select>
                    ) : ["active", "deleted"].includes(k) ? (
                      <input
                        name={k}
                        type="checkbox"
                        value="true"
                        defaultChecked={edit[k]}
                      />
                    ) : (
                      <input
                        name={k}
                        defaultValue={edit[k] ?? ""}
                        required={!["sale", "guide"].includes(k)}
                      />
                    )}
                  </label>
                ))}
                <button>Lưu</button>
                <button type="button" onClick={() => E(null)}>
                  Đóng
                </button>
              </form>
            )}
            {key === "productImage" &&
              writable &&
              data.writable.includes("product") && (
                <label>
                  Đăng nhiều ảnh cho ID sản phẩm đang nhập
                  <input
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const list = Array.from(e.target.files || []),
                        productId =
                          document.querySelector<HTMLSelectElement>(
                            "[name=productId]",
                          )?.value;
                      run(async () => {
                        if (!productId)
                          throw Error("Chọn Thêm và nhập ID trước");
                        for (const file of list) {
                          const image = await new Promise((resolve) => {
                            const reader = new FileReader();
                            reader.onload = () => resolve(reader.result);
                            reader.readAsDataURL(file);
                          });
                          const { url } = await api("admin/upload", { image });
                          await api("admin/data/productImage", {
                            url,
                            productId,
                          });
                        }
                        await load();
                        return "Đã tải lên";
                      });
                    }}
                  />
                </label>
              )}
            {rows.length ? (
              table(rows)
            ) : key === "product" && drafts.length ? null : (
              <p>Không có dữ liệu</p>
            )}
            {(page > 1 || rows.length >= 25) && (
              <>
                <button disabled={page === 1} onClick={() => P(page - 1)}>
                  ←
                </button>{" "}
                {page}{" "}
                <button disabled={rows.length < 25} onClick={() => P(page + 1)}>
                  →
                </button>
              </>
            )}
            {key === "product" && !!drafts.length && page === 1 && (
              <details
                key={section + q}
                className="pendingProducts"
                open={!rows.length}
              >
                <summary>Chờ bổ sung thông tin ({drafts.length})</summary>
                <p>
                  Chưa mở bán. Các mã này chưa được tính vào danh sách xuất
                  Excel.
                </p>
                {drafts.map((d) => (
                  <div key={d.id}>
                    <Photos urls={d.urls} name={d.id} />
                    <div>
                      <strong>{d.name || "Chưa có tên sản phẩm"}</strong>
                      <br />
                      {d.id} ·{" "}
                      {d.raw_price
                        ? "Cần xác nhận giá " + d.raw_price
                        : "Chưa có giá"}
                    </div>
                  </div>
                ))}
              </details>
            )}
          </>
        )}
      </div>
    </main>
  );
}
