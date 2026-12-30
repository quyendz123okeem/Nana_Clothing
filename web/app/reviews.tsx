"use client";
import { useState, useEffect } from "react";
import { Star, BadgeCheck } from "lucide-react";
import { api, auth, type Item } from "./lib";
type Review = Item["reviewList"][number];
const levels = [
  "Rất không hài lòng",
  "Không hài lòng",
  "Bình thường",
  "Hài lòng",
  "Rất hài lòng",
];
export function ReviewForm({
  productId,
  onSaved,
}: {
  productId: string;
  onSaved: (review: Review) => void;
}) {
  const [open, setOpen] = useState(false),
    [rating, setRating] = useState(0),
    [body, setBody] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (!open)
    return (
      <button
        type="button"
        className="outlined reviewStart"
        onClick={() => setOpen(true)}
      >
        Viết đánh giá
      </button>
    );
  return (
    <form
      className="reviewForm"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        if (!rating || !body.trim())
          return setError("Hãy chọn số sao và viết nhận xét.");
        setBusy(true);
        setError("");
        try {
          const review = await api("reviews", {
            productId,
            rating,
            body: body.trim(),
          });
          onSaved(review);
        } catch (e: any) {
          setError(e.message);
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy}>
        <legend>Bạn thấy sản phẩm thế nào?</legend>
        <div className="reviewStars">
          {levels.map((title, i) => (
            <button
              type="button"
              key={title}
              aria-label={i + 1 + " sao"}
              aria-pressed={rating === i + 1}
              title={title}
              onClick={() => setRating(i + 1)}
            >
              <Star size={26} fill={rating > i ? "currentColor" : "none"} />
            </button>
          ))}
        </div>
        <small aria-live="polite">
          {levels[rating - 1] || "Chọn từ 1 đến 5 sao"}
        </small>
        <textarea
          aria-label="Nhận xét sản phẩm"
          rows={3}
          required
          maxLength={1000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Chia sẻ cảm nhận về chất liệu, phom dáng và độ vừa vặn…"
        />
        <small>{body.length}/1000</small>
        {error && <div role="alert">{error}</div>}
        <div className="row">
          <button className="solid" type="submit">
            {busy ? "Đang gửi…" : "Gửi đánh giá"}
          </button>
          <button type="button" onClick={() => setOpen(false)}>
            Hủy
          </button>
        </div>
      </fieldset>
    </form>
  );
}
export default function Reviews({
  productId,
  initial,
}: {
  productId: string;
  initial: Review[];
}) {
  const [status, setStatus] = useState<
    "waiting" | "guest" | "eligible" | "blocked" | "rated" | "error"
  >("waiting");
  const [mine, setMine] = useState<Review>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    if (!auth()) {
      setStatus("guest");
      return;
    }
    api("reviews/" + encodeURIComponent(productId))
      .then((r) => {
        if (!active) return;
        setMine(r.existing ?? undefined);
        setStatus(r.existing ? "rated" : r.eligible ? "eligible" : "blocked");
      })
      .catch((e) => {
        if (active) setStatus(e.status === 401 ? "guest" : "error");
      });
    return () => {
      active = false;
    };
  }, [productId, attempt]);
  const list = mine
    ? [mine, ...initial.filter((r) => r.id !== mine.id)]
    : initial;
  const average = list.length
    ? (list.reduce((n, r) => n + r.rating, 0) / list.length).toLocaleString(
        "vi-VN",
        { minimumFractionDigits: 1, maximumFractionDigits: 1 },
      )
    : "";
  return (
    <div className="customerReviews">
      <div className="reviewTitle">
        <strong>Đánh giá ({list.length})</strong>
        {average && <span>★ {average}/5</span>}
      </div>
      {!list.length && <div>Chưa có đánh giá nào.</div>}
      {status === "guest" && (
        <small>
          Đăng nhập bằng tài khoản đã đặt mua để đánh giá sau khi nhận hàng.
        </small>
      )}
      {status === "blocked" && (
        <small>Chỉ khách đã mua và nhận sản phẩm này mới được đánh giá.</small>
      )}
      {status === "error" && (
        <button onClick={() => retry((n) => n + 1)}>
          Kiểm tra lại quyền đánh giá
        </button>
      )}
      {status === "eligible" && (
        <ReviewForm
          productId={productId}
          onSaved={(r) => {
            setMine(r);
            setStatus("rated");
          }}
        />
      )}
      {status === "rated" && (
        <small role="status">Bạn đã đánh giá sản phẩm này.</small>
      )}
      {list.map((r) => (
        <div className="reviewEntry" key={r.id}>
          <div className="row">
            <b>{r.id === mine?.id ? "Bạn" : r.user.name}</b>
            <small>
              <BadgeCheck size={15} /> Đã mua hàng
            </small>
          </div>
          <div className="reviewScore" aria-label={r.rating + " trên 5 sao"}>
            {"★".repeat(r.rating)}
            {"☆".repeat(5 - r.rating)}{" "}
            <time dateTime={r.createdAt}>
              {new Date(r.createdAt).toLocaleDateString("vi-VN")}
            </time>
          </div>
          <div>{r.body}</div>
        </div>
      ))}
    </div>
  );
}
