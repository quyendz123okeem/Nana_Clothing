"use client";
import { useState } from "react";
import { api, form, session } from "../lib";
import { Eye, EyeOff, LockKeyhole, ArrowLeft } from "lucide-react";
export default function AdminLogin({
  message,
  ready,
}: {
  message: string;
  ready: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [visible, setVisible] = useState(false);
  return (
    <main className="adminAccess">
      <section>
        <a href="/" className="logo">
          <img src="/logo.png" alt="NA&NA" />
          <span>
            <strong>NA&NA</strong>CLOTHING
          </span>
        </a>
        <h1>Đăng nhập quản trị</h1>
        <p>Dành cho quản trị viên và nhân viên cửa hàng.</p>
        <form
          onSubmit={async (e) => {
            const data = form(e);
            if (busy) return;
            setBusy(true);
            setError("");
            try {
              session(await api("auth/admin-login", data));
              await ready();
            } catch (e: any) {
              setError(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Email quản trị
            <input
              autoComplete="username"
              type="email"
              required
              name="email"
              placeholder="Email"
            />
          </label>
          <label>
            Mật khẩu
            <span className="adminPass">
              <input
                type={visible ? "text" : "password"}
                autoComplete="current-password"
                required
                name="password"
                minLength={8}
                placeholder="Mật khẩu"
              />
              <button
                type="button"
                aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
          {(error || message) && <div role="alert">{error || message}</div>}
          <button className="solid" disabled={busy}>
            <LockKeyhole size={16} />
            {busy ? "Đang kiểm tra…" : "Đăng nhập"}
          </button>
        </form>
        <a href="/" className="row">
          <ArrowLeft size={16} /> Quay lại cửa hàng
        </a>
      </section>
    </main>
  );
}
