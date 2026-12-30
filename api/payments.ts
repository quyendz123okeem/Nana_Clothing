import { createHmac, timingSafeEqual } from "crypto";
import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  HttpCode,
  Param,
  Headers,
} from "@nestjs/common";
import { db, env, check, identity } from "./core";
const {
  PUBLIC_URL,
  VNP_TMN,
  VNP_SECRET,
  MOMO_PARTNER,
  MOMO_ACCESS,
  MOMO_SECRET,
  PAYOS_TEST_ORIGIN,
  PAYOS_CLIENT,
  PAYOS_KEY,
  PAYOS_CHECKSUM,
} = env;
export function methods() {
  let list = ["COD"];
  if (PUBLIC_URL?.startsWith("https://")) {
    if (VNP_TMN && VNP_SECRET) list.push("VNPay");
    if (MOMO_PARTNER && MOMO_ACCESS && MOMO_SECRET) list.push("MoMo");
    if (
      PAYOS_CLIENT &&
      PAYOS_KEY &&
      PAYOS_CHECKSUM &&
      PAYOS_TEST_ORIGIN?.startsWith("https://") &&
      !new URL(PAYOS_TEST_ORIGIN).hostname.endsWith("payos.vn")
    )
      list.push("PayOS");
  }
  return list;
}
type Data = Record<string, any>;
export function sign(key: string | undefined, data: Data, vnp = false) {
  check(key, "Thiếu cấu hình");
  const source = Object.keys(data)
    .sort()
    .map(
      (k) =>
        k +
        "=" +
        (vnp
          ? encodeURIComponent(data[k]).replace(/%20/g, "+")
          : (data[k] ?? "")),
    )
    .join("&");
  return {
    source,
    signature: createHmac(vnp ? "sha512" : "sha256", key)
      .update(source)
      .digest("hex"),
  };
}
export function verify(actual: unknown, expected: string) {
  check(
    typeof actual === "string" &&
      /^[0-9a-f]+$/i.test(actual) &&
      actual.length === expected.length &&
      timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex")),
    "Chữ ký không hợp lệ",
  );
}
export async function send(
  url: string,
  data: Data,
  headers: Record<string, string> = {},
) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(data),
    redirect: "error",
    signal: AbortSignal.timeout(35000),
  });
  check(response.ok, "Cổng thanh toán không phản hồi");
  return response.json() as Promise<Data>;
}
export async function checkout(
  method: string,
  orderId: string,
  amount: number,
  ip: string,
) {
  const orderInfo = "NA" + orderId,
    redirectUrl = PUBLIC_URL + "/",
    ipnUrl = PUBLIC_URL + "/api/payments/momo";
  if (method === "VNPay") {
    const date = (ms: number) =>
      new Date(ms + 25200000).toISOString().slice(0, 19).replace(/\D/g, "");
    const { source, signature } = sign(
      VNP_SECRET,
      {
        vnp_Version: "2.1.0",
        vnp_Command: "pay",
        vnp_TmnCode: VNP_TMN,
        vnp_Amount: amount * 100,
        vnp_CreateDate: date(Date.now()),
        vnp_ExpireDate: date(Date.now() + 900000),
        vnp_CurrCode: "VND",
        vnp_IpAddr: ip,
        vnp_Locale: "vn",
        vnp_OrderInfo: orderInfo,
        vnp_OrderType: "other",
        vnp_ReturnUrl: redirectUrl,
        vnp_TxnRef: orderId,
      },
      true,
    );
    return (
      "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?" +
      source +
      "&vnp_SecureHash=" +
      signature
    );
  }
  if (method === "MoMo") {
    const data = {
      amount,
      extraData: "",
      ipnUrl,
      orderId,
      orderInfo,
      partnerCode: MOMO_PARTNER,
      redirectUrl,
      requestId: orderId,
      requestType: "captureWallet",
    };
    return (
      await send("https://test-payment.momo.vn/v2/gateway/api/create", {
        ...data,
        lang: "vi",
        signature: sign(MOMO_SECRET, { ...data, accessKey: MOMO_ACCESS })
          .signature,
      })
    ).payUrl;
  }
  const data = {
    amount,
    cancelUrl: redirectUrl,
    description: orderInfo,
    orderCode: Number(orderId),
    returnUrl: redirectUrl,
  };
  return (
    await send(
      PAYOS_TEST_ORIGIN + "/v2/payment-requests",
      { ...data, signature: sign(PAYOS_CHECKSUM, data).signature },
      { "x-client-id": PAYOS_CLIENT!, "x-api-key": PAYOS_KEY! },
    )
  ).data?.checkoutUrl;
}
export async function settle(
  method: string,
  orderId: string,
  amount: number,
  ref: string,
  ok: boolean,
) {
  check(
    methods().includes(method) &&
      orderId &&
      ref &&
      Number.isSafeInteger(amount),
    "Thông báo không hợp lệ",
  );
  await db.$transaction(async (t) => {
    const p = await t.payment.findUnique({ where: { orderId } });
    check(
      p && p.method === method && p.amount === amount,
      "Sai đơn hoặc số tiền",
    );
    const reference = method + ":" + (ok ? ref : orderId + ":failed:" + ref);
    const previous = await t.paymentTransaction.findUnique({
      where: { reference },
    });
    if (previous) {
      check(
        previous.paymentId === p.id &&
          (ok
            ? ["PAID", "LATE_PAYMENT"].includes(previous.status)
            : previous.status === "FAILED"),
        "Trùng giao dịch",
      );
      return;
    }
    const status = ok ? "PAID" : "FAILED";
    const changed = await t.payment.updateMany({
      where: { id: p.id, status: "PENDING" },
      data: { status },
    });
    if (!changed.count) {
      if (
        ok &&
        (
          await t.payment.updateMany({
            where: { id: p.id, status: { in: ["EXPIRED", "FAILED"] } },
            data: { status: "REVIEW" },
          })
        ).count
      ) {
        await t.paymentTransaction.create({
          data: { paymentId: p.id, amount, reference, status: "LATE_PAYMENT" },
        });
        await t.order.update({
          where: { id: orderId },
          data: { status: "REVIEW" },
        });
        return;
      }
      check(
        (await t.paymentTransaction.findUnique({ where: { reference } }))
          ?.paymentId === p.id &&
          (await t.paymentTransaction.findUnique({ where: { reference } }))
            ?.status === status,
        "Cần đối soát",
      );
      return;
    }
    await t.paymentTransaction.create({
      data: { reference, paymentId: p.id, status, amount },
    });
    await t.order.update({
      where: { id: orderId },
      data: { status: ok ? "CONFIRMED" : "FAILED" },
    });
    if (!ok) await release(t, orderId);
  });
}
import { Prisma } from "@prisma/client";
export async function release(t: Prisma.TransactionClient, orderId: string) {
  for (const item of await t.orderItem.findMany({
    where: { orderId },
    orderBy: { variantId: "asc" },
  })) {
    await t.productVariant.update({
      where: { id: item.variantId },
      data: { stock: { increment: item.quantity } },
    });
    await t.inventoryTransaction.create({
      data: {
        variantId: item.variantId,
        delta: item.quantity,
        reason: "Hoàn kho " + orderId,
      },
    });
  }
}
@Controller("payments")
export class Payments {
  @Get() list() {
    return methods();
  }
  @Get("vnpay") async vnp(@Query() q: Data) {
    const { vnp_SecureHash, vnp_SecureHashType, ...data } = q;
    verify(vnp_SecureHash, sign(VNP_SECRET, data, true).signature);
    check(data.vnp_TmnCode === VNP_TMN, "Sai merchant");
    await settle(
      "VNPay",
      data.vnp_TxnRef,
      Number(data.vnp_Amount) / 100,
      data.vnp_TransactionNo,
      data.vnp_ResponseCode === "00" && data.vnp_TransactionStatus === "00",
    );
    return { RspCode: "00", Message: "OK" };
  }
  @Post("momo") @HttpCode(204) async momo(@Body() b: Data) {
    const keys =
      "amount extraData message orderId orderInfo orderType partnerCode payType requestId responseTime resultCode transId".split(
        " ",
      );
    verify(
      b.signature,
      sign(MOMO_SECRET, {
        accessKey: MOMO_ACCESS,
        ...Object.fromEntries(keys.map((k) => [k, b[k]])),
      }).signature,
    );
    check(
      b.partnerCode === MOMO_PARTNER &&
        b.orderId === b.requestId &&
        Number.isSafeInteger(b.transId),
      "Sai merchant hoặc mã đơn",
    );
    if ([1000, 7000, 7002, 9000].includes(Number(b.resultCode))) return;
    await settle(
      "MoMo",
      b.orderId,
      b.amount,
      String(b.transId),
      b.resultCode === 0,
    );
  }
  @Post("payos") @HttpCode(200) async payos(@Body() b: Data) {
    verify(b.signature, sign(PAYOS_CHECKSUM, b.data ?? {}).signature);
    check(
      b.data.code === "00" && b.data.currency === "VND",
      "Giao dịch không hợp lệ",
    );
    await settle(
      "PayOS",
      String(b.data.orderCode),
      b.data.amount,
      b.data.reference,
      true,
    );
    return { ok: true };
  }
  @Get(":id") async history(
    @Param("id") orderId: string,
    @Headers("authorization") h: string,
  ) {
    return db.payment.findFirstOrThrow({
      where: { orderId, order: { userId: await identity(h) } },
      include: { paymentTransactionList: true },
    });
  }
}
