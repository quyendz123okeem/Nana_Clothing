"use client";
import { useEffect, useState } from "react";
import { api, form, session } from "./lib";
type Challenge = {
  local: boolean;
  challengeId: string;
  masked: string;
  expiresAt: string;
  resendAfter: number;
};
export default function Signup({
  back,
  done,
}: {
  back: () => void;
  done: () => Promise<void>;
}) {
  const [pending, setPending] = useState<Challenge>(),
    [draft, setDraft] = useState<Record<string, string>>({}),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [seconds, tick] = useState(0);
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => tick((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [pending]);
  async function submit(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function start(data: Record<string, string>) {
    const r = await api("auth/register", data);
    setDraft(data);
    setPending(r);
    tick(r.resendAfter);
  }
  return (
    <div className="stack">
      <h2>{pending ? "Xác nhận số điện thoại" : "Đăng ký"}</h2>
      {pending ? (
        <form
          className="stack"
          key={pending.challengeId}
          onSubmit={(e) => {
            const { code } = form(e);
            submit(async () => {
              session(
                await api("auth/register/confirm", {
                  challengeId: pending.challengeId,
                  code,
                }),
              );
              setDraft({});
              await done();
            });
          }}
        >
          {pending.local ? (
            <div className="otpInfo">
              <b>Chế độ thử trên máy · Không gửi SMS</b>
              <p>
                Mở tệp sau trong thư mục dự án để lấy mã cho số {pending.masked}
                .
              </p>
              <code>.sms-dev/{pending.challengeId}.txt</code>
            </div>
          ) : (
            <p>Nhập mã SMS gửi đến số {pending.masked}.</p>
          )}
          <small>
            Mã hết hạn lúc{" "}
            {new Date(pending.expiresAt).toLocaleTimeString("vi-VN")}.
          </small>
          <input
            type="text"
            required
            name="code"
            aria-label="Mã xác nhận"
            placeholder="Mã xác nhận"
            autoFocus
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{4,10}"
            maxLength={10}
          />
          <button className="solid" disabled={busy}>
            {busy ? "Đang xử lý…" : "Xác nhận đăng ký"}
          </button>
          <button
            type="button"
            disabled={busy || seconds > 0}
            onClick={() => submit(() => start(draft))}
          >
            Gửi lại mã{seconds ? " (" + seconds + "s)" : ""}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setPending(undefined);
              setError("");
            }}
          >
            Sửa thông tin
          </button>
        </form>
      ) : (
        <form
          key="new"
          className="stack"
          onSubmit={(e) => {
            const data = form(e);
            submit(() => start(data));
          }}
        >
          <input
            name="name"
            required
            defaultValue={draft.name}
            aria-label="Họ tên"
            placeholder="Họ tên"
            autoComplete="name"
          />
          <input
            type="email"
            name="email"
            required
            defaultValue={draft.email}
            aria-label="Email"
            placeholder="Email"
            autoComplete="email"
          />
          <input
            type="tel"
            name="phone"
            required
            defaultValue={draft.phone}
            aria-label="Số điện thoại nhận mã"
            placeholder="Số điện thoại nhận mã"
            autoComplete="tel"
          />
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            aria-label="Mật khẩu (từ 8 ký tự)"
            placeholder="Mật khẩu (từ 8 ký tự)"
          />
          <p>
            Email dùng để đăng nhập. Xác nhận số điện thoại trước khi tạo tài
            khoản.
          </p>
          <button className="solid" disabled={busy}>
            {busy ? "Đang xử lý…" : "Nhận mã xác nhận"}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-rose-700">
          {error}
        </p>
      )}
      <button onClick={back} disabled={busy}>
        Quay lại đăng nhập
      </button>
    </div>
  );
}
