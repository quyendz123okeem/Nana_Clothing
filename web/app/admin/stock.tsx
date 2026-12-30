import { useEffect, useRef, useState } from "react";
import { api } from "../lib";
import { X, Plus, Package } from "lucide-react";

type Variant = {
  id: string;
  updatedAt: string;
  color: { name: string };
  size: { name: string };
  stock: number;
};
type Product = {
  id: string;
  name: string;
  productImageList: { url: string }[];
  productVariantList: Variant[];
};
const sizes = ["S", "M", "L", "XL", "2XL"];
const keyOf = (s: string) =>
  s.trim().normalize("NFC").replace(/\s+/g, " ").toLowerCase();

export function StockEditor({
  product,
  colors,
  canCreate,
  close,
  saved,
}: {
  product: Product;
  colors: { name: string }[];
  canCreate: boolean;
  close: () => void;
  saved: (total: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const variants = product.productVariantList;
  const [rows, setRows] = useState(() =>
    Array.from(new Set(variants.map((v) => v.color.name)), (color) => ({
      color,
      values: sizes.map(
        (size) =>
          variants
            .find((v) => v.color.name === color && v.size.name === size)
            ?.stock.toString() ?? "",
      ),
    })),
  );
  const [color, setColor] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const total = rows.reduce(
    (sum, r) => sum + r.values.reduce((n, v) => n + Number(v), 0),
    0,
  );
  function add() {
    const name = color.trim().normalize("NFC").replace(/\s+/g, " ");
    if (!name) return setError("Chọn hoặc nhập màu trước khi thêm.");
    if (rows.some((r) => keyOf(r.color) === keyOf(name)))
      return setError("Màu này đã có trong bảng.");
    const match = colors.find((c) => keyOf(c.name) === keyOf(name));
    if (!match && !canCreate) return setError("Bạn chỉ có thể chọn màu đã có.");
    setRows([
      ...rows,
      { color: match?.name || name, values: sizes.map(() => "") },
    ]);
    setColor("");
    setError("");
  }
  const changes = rows.flatMap((r) =>
    r.values.flatMap((value, i) => {
      const old = variants.find(
        (v) => v.color.name === r.color && v.size.name === sizes[i],
      );
      if (value === "" || Number(value) === old?.stock) return [];
      return [
        {
          color: r.color,
          size: sizes[i],
          stock: Number(value),
          updatedAt: old?.updatedAt ?? null,
        },
      ];
    }),
  );
  async function save() {
    if (busy) return;
    if (color.trim())
      return setError(
        "Nhấn Thêm màu hoặc xóa tên màu chưa thêm trước khi lưu.",
      );
    if (!changes.length) return setError("Chưa có thay đổi để lưu.");
    if (rows.some((r) => r.values.every((v) => v === "")))
      return setError(
        "Hãy nhập ít nhất một size cho mỗi màu hoặc bỏ dòng trống.",
      );
    setBusy(true);
    setError("");
    try {
      const result = await api("admin/stock", {
        productId: product.id,
        changes,
      });
      localStorage.setItem(
        "stockUpdated",
        JSON.stringify({ id: product.id, time: Date.now() }),
      );
      saved(result.total);
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="stockEditor"
      aria-labelledby="stockTitle"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="stockHeading">
          {product.productImageList[0] && (
            <img src={product.productImageList[0].url} alt="" />
          )}
          <div>
            <small>{product.id}</small>
            <h2 id="stockTitle">Màu sắc, size và tồn kho</h2>
            <p>{product.name}</p>
          </div>
          <button
            type="button"
            className="stockQuiet"
            aria-label="Đóng"
            disabled={busy}
            onClick={close}
          >
            <X size={20} />
          </button>
        </div>
        <fieldset disabled={busy}>
          <div className="stockAdd">
            <input
              aria-label="Tên màu"
              list="stockColors"
              placeholder={
                canCreate ? "Chọn hoặc nhập màu mới" : "Chọn màu có sẵn"
              }
              maxLength={60}
              value={color}
              onChange={(e) => setColor(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
            />
            <datalist id="stockColors">
              {colors.map((c) => (
                <option value={c.name} key={c.name} />
              ))}
            </datalist>
            <button type="button" onClick={add}>
              <Plus size={16} /> Thêm màu
            </button>
          </div>
          <p className="stockHint">
            Để trống size không bán. Nhập 0 nếu hết hàng. Số lượng là tồn hiện
            tại, không phải số nhập thêm.
          </p>
          {rows.map((r, i) => (
            <div key={r.color} className="stockLine">
              <div>
                <strong>{r.color}</strong>
                {variants.some((v) => v.color.name === r.color) ? (
                  <button
                    type="button"
                    className="stockQuiet"
                    onClick={() =>
                      setRows(
                        rows.map((x) =>
                          x === r
                            ? {
                                ...x,
                                values: x.values.map((v) =>
                                  v === "" ? "" : "0",
                                ),
                              }
                            : x,
                        ),
                      )
                    }
                  >
                    Đặt về 0
                  </button>
                ) : (
                  <button
                    type="button"
                    className="stockQuiet"
                    onClick={() => setRows(rows.filter((x) => x !== r))}
                  >
                    Bỏ màu
                  </button>
                )}
              </div>
              {sizes.map((size, j) => (
                <label key={size}>
                  {size}
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    max="1000000"
                    step="1"
                    placeholder="–"
                    aria-label={r.color + " " + size}
                    required={variants.some(
                      (v) => v.color.name === r.color && v.size.name === size,
                    )}
                    value={r.values[j]}
                    onChange={(e) =>
                      setRows(
                        rows.map((x, n) =>
                          n === i
                            ? {
                                ...x,
                                values: x.values.map((v, k) =>
                                  k === j ? e.target.value : v,
                                ),
                              }
                            : x,
                        ),
                      )
                    }
                  />
                </label>
              ))}
            </div>
          ))}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className="stockFooter">
          <strong>
            <Package size={18} /> Tổng tồn · {total.toLocaleString("vi-VN")}
          </strong>
          <button
            type="button"
            className="stockQuiet"
            disabled={busy}
            onClick={close}
          >
            Hủy
          </button>
          <button type="submit" disabled={busy}>
            {busy ? "Đang lưu…" : "Lưu tồn kho"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
