"use client";
import { useState, useEffect, useRef } from "react";
import { api, auth, session, form, money } from "./lib";
import { ReviewForm } from "./reviews";
import Signup from "./signup";
import { Tracking, statusText } from "./tracking";
export default function Account({ user, account, run, note, google }: any) {
  const [mode, M] = useState("Đăng nhập"),
    [orders, O] = useState<any[]>([]);
  const [status, setStatus] = useState("loading");
  const sequence = useRef(0);
  const [notifications, setNotifications] = useState<any[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  async function refresh() {
    const seq = ++sequence.current;
    setStatus("loading");
    try {
      const list = await api("orders");
      if (sequence.current !== seq) return;
      O(list);
      setStatus("ready");
    } catch (e) {
      if (sequence.current === seq) setStatus("error");
      return;
    }
    const alerts = await api("users/notifications");
    if (sequence.current === seq) setNotifications(alerts);
  }
  useEffect(() => {
    if (user) run(refresh);
    return () => {
      sequence.current++;
    };
  }, [user]);
  useEffect(() => {
    if (!google || user) return;
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.onload = () => {
      const g = (window as any).google.accounts.id;
      g.initialize({
        client_id: google,
        callback: ({ credential }: any) =>
          run(async () => {
            session(await api("auth/google", { credential }));
            await account();
          }),
      });
      if (ref.current) g.renderButton(ref.current, { theme: "outline" });
    };
    document.head.append(s);
    return () => s.remove();
  }, [google, user]);
  if (!user && mode === "Đăng ký")
    return (
      <Signup
        back={() => M("Đăng nhập")}
        done={async () => {
          await account();
          note("Đã tạo tài khoản");
        }}
      />
    );
  if (!user)
    return (
      <div className="stack">
        <h2>{mode}</h2>
        <form
          className="stack"
          onSubmit={(e) => {
            const data = form(e);
            run(async () => {
              if (mode === "Quên mật khẩu") {
                await api("auth/code", { ...data, purpose: "reset" });
                M("Đặt lại mật khẩu");
                note("Kiểm tra email để lấy mã");
                return;
              }
              if (mode === "Đặt lại mật khẩu") {
                await api("auth/confirm", data);
                M("Đăng nhập");
                note("Đã đổi mật khẩu");
                return;
              }
              session(await api("auth/login", data));
              await account();
              note("Đã đăng nhập");
            });
          }}
        >
          {mode === "Đặt lại mật khẩu" ? (
            <input
              required
              name="code"
              aria-label="Mã trong email"
              placeholder="Mã trong email"
            />
          ) : (
            <label>
              Email
              <input type="email" required name="email" placeholder="Email" />
            </label>
          )}
          {mode !== "Quên mật khẩu" && (
            <input
              aria-label="Mật khẩu"
              type="password"
              required
              name="password"
              minLength={8}
              placeholder="Mật khẩu (từ 8 ký tự)"
            />
          )}
          <button className="solid">{mode}</button>
        </form>
        <div ref={ref} />
        {["Đăng ký", "Đăng nhập", "Quên mật khẩu"]
          .filter((i) => i !== mode)
          .map((i) => (
            <button key={i} onClick={() => M(i)}>
              {i}
            </button>
          ))}
      </div>
    );
  return (
    <div className="stack">
      <h2>{user.name}</h2>
      <p>{user.email}</p>
      {user.phone && (
        <p>
          {user.phone} ·{" "}
          {user.phoneVerifiedAt
            ? "Đã xác nhận qua SMS"
            : "Số điện thoại thử nghiệm"}
        </p>
      )}
      {user.roles.some((r: string) =>
        ["Admin", "Super Admin", "Staff"].includes(r),
      ) && (
        <a className="solid" href="/admin">
          Quản trị cửa hàng
        </a>
      )}
      <button
        onClick={() =>
          run(async () => {
            await api("auth/logout", {});
            session();
            location.assign("/");
          })
        }
      >
        Đăng xuất
      </button>
      {!user.verified && (
        <>
          <button
            onClick={() =>
              run(async () => {
                await api("auth/code", {
                  email: user.email,
                  purpose: "verify",
                });
                note("Đã gửi mã");
              })
            }
          >
            Gửi mã xác minh
          </button>
          <form
            onSubmit={(e) => {
              const data = form(e);
              run(async () => {
                await api("auth/confirm", data);
                await account();
              });
            }}
          >
            <input
              required
              name="code"
              aria-label="Mã trong email"
              placeholder="Mã trong email"
            />
            <button>Xác minh</button>
          </form>
        </>
      )}
      <details>
        <summary>Hồ sơ & địa chỉ</summary>
        <form
          className="row"
          onSubmit={(e) => {
            const d = form(e);
            run(async () => {
              await api("users/me", d, "PATCH");
              await account();
            });
          }}
        >
          <input
            aria-label="Họ và tên tài khoản"
            name="name"
            required
            defaultValue={user.name}
          />
          <button>Lưu</button>
        </form>
        {user.addressList.map((a: any) => (
          <p key={a.id}>
            {a.line}{" "}
            <button
              onClick={() =>
                run(async () => {
                  await api("users/addresses/" + a.id, undefined, "DELETE");
                  await account();
                })
              }
            >
              Xóa
            </button>
          </p>
        ))}
        <form
          className="stack"
          onSubmit={(e) => {
            const d = form(e);
            run(async () => {
              await api("users/addresses", d);
              await account();
              note("Đã lưu");
            });
          }}
        >
          <input
            name="name"
            required
            aria-label="Người nhận"
            placeholder="Người nhận"
          />
          <input
            name="phone"
            required
            aria-label="Số điện thoại"
            placeholder="Số điện thoại"
          />
          <input
            name="line"
            required
            aria-label="Địa chỉ"
            placeholder="Địa chỉ"
          />
          <button className="outlined">Thêm địa chỉ</button>
        </form>
      </details>
      {notifications.length > 0 && (
        <details>
          <summary>
            Thông báo ({notifications.filter((n) => !n.read).length} chưa đọc)
          </summary>
          {notifications.map((n) => (
            <p key={n.id}>{n.body}</p>
          ))}
          <button
            onClick={() =>
              run(async () => {
                await api("users/notifications/read", {});
                await refresh();
              })
            }
          >
            Đánh dấu đã đọc
          </button>
        </details>
      )}
      {status === "loading" ? (
        <div className="loadingOrders" role="status">
          Đang tải đơn hàng…
        </div>
      ) : status === "error" ? (
        <button onClick={() => run(refresh)}>
          Không tải được đơn hàng · Thử lại
        </button>
      ) : orders.length ? (
        <b>Đơn hàng ({orders.length})</b>
      ) : (
        <p>Bạn chưa có đơn hàng.</p>
      )}
      {status === "ready" &&
        orders.map((o) => (
          <details key={o.id}>
            <summary>
              #{o.id} · {money(o.total)} · {statusText(o.status)}
            </summary>
            <Tracking order={o} />
            {o.orderItemList.map((l: any) => (
              <div key={l.id}>
                {l.title} × {l.quantity}
                {o.status === "DELIVERED" &&
                  o.orderItemList.find(
                    (x: any) => x.variant.productId === l.variant.productId,
                  ).id === l.id &&
                  (l.myRating ? (
                    <div className="reviewScore">
                      Đã đánh giá · {l.myRating}/5 ★
                    </div>
                  ) : (
                    <ReviewForm
                      productId={l.variant.productId}
                      onSaved={(r) => {
                        O((old) =>
                          old.map((order) => ({
                            ...order,
                            orderItemList: order.orderItemList.map(
                              (line: any) =>
                                line.variant.productId === l.variant.productId
                                  ? { ...line, myRating: r.rating }
                                  : line,
                            ),
                          })),
                        );
                        note("Đã đăng đánh giá");
                      }}
                    />
                  ))}
              </div>
            ))}
            {o.status === "PENDING" && o.paymentList?.method === "COD" && (
              <button
                onClick={() =>
                  run(async () => {
                    await api("orders/" + o.id + "/cancel", {});
                    await refresh();
                  })
                }
              >
                Hủy đơn
              </button>
            )}
            {!o.returnList && o.status === "DELIVERED" && (
              <form
                onSubmit={(e) => {
                  const d = form(e);
                  run(async () => {
                    await api("orders/" + o.id + "/return", d);
                    await refresh();
                  });
                }}
              >
                <input
                  name="reason"
                  required
                  aria-label="Lý do"
                  placeholder="Lý do"
                />
                <button>Yêu cầu trả hàng</button>
              </form>
            )}
          </details>
        ))}
    </div>
  );
}
