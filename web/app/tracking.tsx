"use client";
import { useState } from "react";
import { api, money, form } from "./lib";
const labels: Record<string, string> = {
  PENDING: "Chờ xác nhận",
  PAID: "Đã thu tiền",
  SHIPPED: "Đang giao",
  CONFIRMED: "Đã xác nhận",
  DELIVERED: "Đã giao",
  CANCELLED: "Đã hủy",
  EXPIRED: "Hết hạn",
  FAILED: "Thất bại",
  REVIEW: "Chờ đối soát",
  RETURNED: "Đã nhận hàng trả",
  REFUND_PENDING: "Đang hoàn tiền",
  REFUNDED: "Đã hoàn tiền",
  APPROVED: "Đã duyệt",
  REJECTED: "Từ chối",
  REQUESTED: "Đã yêu cầu",
  RECEIVED: "Đã nhận lại",
};
export const statusText = (v: string) => labels[v] || v;
export function Tracking({ order: o }: { order: any }) {
  return (
    <div className="stack">
      <p>
        {statusText(o.status)} · {o.paymentList?.method} ·{" "}
        {o.paymentList?.status === "PENDING"
          ? "Chưa thu tiền"
          : statusText(o.paymentList?.status)}
      </p>
      {o.shipmentList && (
        <p>
          Vận đơn {o.shipmentList.tracking} · {o.shipmentList.carrier} ·{" "}
          {statusText(o.shipmentList.status)}
        </p>
      )}
      {o.returnList && <p>Trả hàng · {statusText(o.returnList.status)}</p>}
      {o.paymentList?.checkoutUrl && o.paymentList.status === "PENDING" && (
        <a className="solid" href={o.paymentList.checkoutUrl}>
          Tiếp tục thanh toán
        </a>
      )}
      {o.paymentList?.paymentTransactionList?.map((t: any) => (
        <p key={t.id}>
          {new Date(t.createdAt).toLocaleString("vi-VN")} ·{" "}
          {statusText(t.status)} · {money(t.amount)}
        </p>
      ))}
    </div>
  );
}
export default function Lookup({
  receipt,
}: {
  receipt?: { id: string; email: string; phone: string };
}) {
  const [order, setOrder] = useState<any>(),
    [message, setMessage] = useState("");
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        const data = form(e);
        setOrder(null);
        setMessage("Đang tra cứu…");
        try {
          setOrder(await api("orders/lookup", data));
          setMessage("");
        } catch (e: any) {
          setMessage(e.message);
        }
      }}
    >
      <input
        name="id"
        defaultValue={receipt?.id}
        aria-label="Mã đơn hàng"
        placeholder="Mã đơn hàng"
        required
      />
      <input
        type="email"
        name="email"
        defaultValue={receipt?.email}
        aria-label="Email đặt hàng"
        placeholder="Email đặt hàng"
        required
      />
      <input
        name="phone"
        defaultValue={receipt?.phone}
        required
        pattern="0[0-9]{9}"
        aria-label="Số điện thoại nhận hàng"
        placeholder="Số điện thoại nhận hàng"
      />
      <button className="solid">Tra cứu</button>
      <p role="status">{message}</p>
      {order && (
        <>
          <b>
            #{order.id} · {money(order.total)}
          </b>
          <Tracking order={order} />
          {order.orderItemList.map((l: any, i: number) => (
            <p key={i}>
              {l.title} × {l.quantity}
            </p>
          ))}
        </>
      )}
    </form>
  );
}
