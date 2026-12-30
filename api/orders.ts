import { shopProduct } from "./clothing";
import {
  ConflictException,
  Controller,
  Post,
  Get,
  Body,
  Headers,
  Param,
  Ip,
} from "@nestjs/common";
import { z } from "zod";
import { Throttle } from "@nestjs/throttler";
import { ApiBody } from "@nestjs/swagger";
import { digest, reviewFields } from "./core";
import { randomInt } from "crypto";
import { db, address, str, quantity, mail, identity, check } from "./core";
import { checkout, methods, release } from "./payments";
import { Prisma } from "@prisma/client";
const item = z.object({ variantId: str, quantity }),
  basket = z.object({
    items: z.array(item).max(50),
    code: z.string().trim().max(50).default(""),
  });
export function totals(
  subtotal: number,
  percent: number,
  fee: number,
  free: number,
) {
  const discount = Math.floor((subtotal * percent) / 100),
    shipping = subtotal >= free ? 0 : fee;
  return { shipping, discount, total: subtotal - discount + shipping };
}
async function quote(t: Prisma.TransactionClient, b: z.infer<typeof basket>) {
  check(b.items.length, "Giỏ hàng trống");
  const variants = await t.productVariant.findMany({
    where: {
      id: { in: b.items.map((i) => i.variantId) },
      product: shopProduct,
    },
    include: { product: true, color: true, size: true },
  });
  check(
    variants.length === b.items.length,
    "Sản phẩm không hợp lệ hoặc trùng lặp",
  );
  const lines = b.items
    .map((i) => {
      const v = variants.find((v) => v.id === i.variantId)!;
      check(v.stock >= i.quantity, "Không đủ hàng cho " + v.product.name);
      return {
        ...i,
        title: [v.product.name, v.color.name, v.size.name].join(" · "),
        price: v.product.sale ?? v.product.price,
      };
    })
    .sort((a, b) => a.variantId.localeCompare(b.variantId));
  const coupon = b.code
    ? await t.coupon.findFirst({
        where: {
          code: b.code.toUpperCase(),
          active: true,
          expires: { gt: new Date() },
        },
      })
    : null;
  check(!b.code || coupon, "Mã giảm giá không hợp lệ");
  const settings = Object.fromEntries(
    (await t.setting.findMany()).map((s) => [s.name, Number(s.value)]),
  );
  const subtotal = lines.reduce((s, i) => s + i.price * i.quantity, 0);
  const summary = totals(
    subtotal,
    coupon?.percent ?? 0,
    settings.shipping,
    settings.freeFrom,
  );
  check(
    Number.isSafeInteger(summary.total) &&
      summary.total > 0 &&
      summary.total < 2147483647,
    "Kiểm tra cấu hình giá hoặc số lượng",
  );
  return { lines, coupon, summary };
}
@Controller()
export class Orders {
  @Post("cart/merge") async merge(
    @Headers("authorization") h: string,
    @Body() raw: unknown,
  ) {
    const userId = await identity(h);
    const { items, likes } = basket
      .extend({ likes: z.array(str).max(500) })
      .parse(raw);
    return db.$transaction(async (t) => {
      const cart = await t.cart.upsert({
        where: { userId },
        create: { userId },
        update: {},
        include: { cartItemList: true },
      });
      const variants = await t.productVariant.findMany({
        where: {
          id: { in: items.map((i) => i.variantId) },
          product: shopProduct,
          stock: { gt: 0 },
        },
      });
      const merged = new Map(
        cart.cartItemList.map((i) => [i.variantId, i.quantity]),
      );
      let adjusted = false;
      for (const i of items) {
        const v = variants.find((v) => v.id === i.variantId);
        if (!v || (!merged.has(v.id) && merged.size >= 50)) {
          adjusted = true;
          continue;
        }
        const count = Math.min(
          v.stock,
          Math.max(merged.get(v.id) || 0, i.quantity),
        );
        if (count < i.quantity) adjusted = true;
        merged.set(v.id, count);
      }
      if (items.length)
        await t.cart.update({
          where: { userId },
          data: {
            cartItemList: {
              deleteMany: {},
              create: Array.from(merged, ([variantId, quantity]) => ({
                variantId,
                quantity,
              })),
            },
          },
        });
      const products = await t.product.findMany({
        where: { id: { in: likes }, ...shopProduct },
        select: { id: true },
      });
      if (products.length)
        await t.wishlist.createMany({
          data: products.map((p) => ({ userId, productId: p.id })),
          skipDuplicates: true,
        });
      return { adjusted };
    });
  }
  @Get("cart") async cart(@Headers("authorization") h: string) {
    return db.cartItem.findMany({
      where: {
        cart: { userId: await identity(h) },
        variant: { product: shopProduct },
      },
      include: { variant: true },
    });
  }
  @Post("cart") async save(
    @Headers("authorization") h: string,
    @Body() body: unknown,
  ) {
    const userId = await identity(h),
      { items } = basket.parse(body);
    if (items.length) await quote(db, { items, code: "" });
    return db.cart.upsert({
      where: { userId },
      create: { userId, cartItemList: { create: items } },
      update: { cartItemList: { deleteMany: {}, create: items } },
    });
  }
  @Post("coupons/quote") async calculate(@Body() body: unknown) {
    const { lines, summary } = await quote(db, basket.parse(body));
    return { ...summary, lines };
  }
  @ApiBody({
    schema: {
      type: "object",
      required: ["name", "email", "phone", "line", "method", "items"],
      properties: {
        name: { type: "string" },
        phone: { type: "string" },
        line: { type: "string" },
        email: { type: "string", format: "email" },
        code: { type: "string" },
        method: { enum: ["COD", "VNPay", "MoMo", "PayOS"], type: "string" },
        requestKey: { type: "string", format: "uuid" },
        expectedTotal: { type: "integer" },
        direct: { type: "boolean" },
        items: {
          type: "array",
          items: {
            type: "object",
            required: ["variantId", "quantity"],
            properties: {
              variantId: { type: "string" },
              quantity: { type: "integer", minimum: 1, maximum: 50 },
            },
          },
        },
      },
    },
  })
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post("orders")
  async order(
    @Body() body: unknown,
    @Headers("authorization") h: string,
    @Ip() ip: string,
  ) {
    const b = basket
      .merge(address)
      .extend({
        email: z.email(),
        method: str,
        requestKey: z.uuid().optional(),
        expectedLines: z
          .array(
            z.object({ variantId: str, price: z.number().int(), quantity }),
          )
          .max(50)
          .optional(),
        expectedTotal: z.number().int().positive().optional(),
        direct: z.boolean().optional(),
      })
      .parse(body);
    check(methods().includes(b.method), "Cổng thanh toán chưa được cấu hình");
    const userId = h ? await identity(h) : null,
      id = String(randomInt(10000000000000, 99999999999999));
    const requestKey = b.requestKey ? digest(b.requestKey) : null,
      requestDigest = requestKey ? digest(JSON.stringify([userId, b])) : null;
    const result = await db.$transaction(async (t) => {
      if (requestKey) {
        await t.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${requestKey},0))`;
        const old = await t.order.findUnique({
          where: { requestKey },
          include: { paymentList: true },
        });
        if (old) {
          check(
            old.requestDigest === requestDigest,
            "Mã yêu cầu đã được dùng cho đơn khác",
          );
          return {
            id: old.id,
            total: old.total,
            repeated: true,
            url:
              old.paymentList?.status === "PENDING"
                ? old.paymentList.checkoutUrl
                : null,
          };
        }
      }
      const { lines, coupon, summary } = await quote(t, b);
      check(
        (!b.expectedTotal || b.expectedTotal === summary.total) &&
          (!b.expectedLines ||
            (lines.length === b.expectedLines.length &&
              lines.every((l) =>
                b.expectedLines!.some(
                  (e) =>
                    e.variantId === l.variantId &&
                    e.quantity === l.quantity &&
                    e.price === l.price,
                ),
              ))),
        "Tổng tiền đã thay đổi. Vui lòng tính lại trước khi đặt hàng.",
      );
      for (const i of lines) {
        const r = await t.productVariant.updateMany({
          where: { id: i.variantId, stock: { gte: i.quantity } },
          data: { stock: { decrement: i.quantity } },
        });
        check(r.count, "Sản phẩm vừa hết hàng");
        await t.inventoryTransaction.create({
          data: { variantId: i.variantId, delta: -i.quantity, reason: id },
        });
      }
      await t.order.create({
        data: {
          id,
          userId,
          requestKey,
          requestDigest,
          email: b.email,
          ...address.parse(b),
          ...summary,
          status: "PENDING",
          orderItemList: { create: lines },
          paymentList: {
            create: {
              method: b.method,
              expiresAt:
                b.method === "COD" ? null : new Date(Date.now() + 15 * 60000),
              amount: summary.total,
              status: "PENDING",
            },
          },
          couponUsageList: coupon
            ? { create: { couponId: coupon.id } }
            : undefined,
        },
      });
      if (userId && !b.direct)
        await t.cartItem.deleteMany({ where: { cart: { userId } } });
      return { id, total: summary.total, repeated: false };
    });
    if (result.repeated)
      return { ...result, warning: "Đơn này đã được ghi nhận trước đó." };
    const { total } = result;
    let url;
    if (b.method !== "COD") {
      try {
        url = await checkout(b.method, id, total, ip);
        check(
          typeof url === "string" && url.startsWith("https://"),
          "URL không hợp lệ",
        );
        await db.payment.updateMany({
          where: { orderId: id, status: "PENDING" },
          data: { checkoutUrl: url },
        });
      } catch {
        return {
          id,
          total,
          warning:
            "Chưa nhận được liên kết thanh toán. Liên hệ cửa hàng để đối soát, không đặt lại.",
        };
      }
    }
    const sent = await mail(
      b.email,
      "NA&NA • Đơn " + id,
      "Đã nhận đơn " +
        id +
        " với tổng tiền " +
        total +
        " đ. Phương thức " +
        b.method,
    ).then(
      () => true,
      () => false,
    );
    return { id, total, url, sent };
  }
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  @Post("orders/lookup")
  async lookup(@Body() raw: unknown) {
    const input = z
      .object({ id: str, email: z.email(), phone: address.shape.phone })
      .parse(raw);
    return db.order.findFirstOrThrow({
      where: input,
      select: {
        id: true,
        createdAt: true,
        status: true,
        total: true,
        shipmentList: true,
        paymentList: { select: { method: true, status: true } },
        returnList: { select: { status: true } },
        orderItemList: { select: { title: true, quantity: true } },
      },
    });
  }
  @Get("orders") async history(@Headers("authorization") h: string) {
    const userId = await identity(h);
    const orders = await db.order.findMany({
      where: { userId },
      include: {
        orderItemList: { include: { variant: true } },
        paymentList: { include: { paymentTransactionList: true } },
        returnList: true,
        shipmentList: true,
      },
      orderBy: { createdAt: "desc" },
    });
    const reviews = await db.review.findMany({
      where: { userId },
      select: { productId: true, rating: true },
    });
    const rated = new Map(reviews.map((r) => [r.productId, r.rating]));
    return orders.map((o) => ({
      ...o,
      orderItemList: o.orderItemList.map((l) => ({
        ...l,
        myRating: rated.get(l.variant.productId) ?? null,
      })),
      requestKey: undefined,
      requestDigest: undefined,
      paymentList: o.paymentList
        ? {
            ...o.paymentList,
            checkoutUrl:
              o.paymentList.status === "PENDING"
                ? o.paymentList.checkoutUrl
                : null,
          }
        : null,
    }));
  }
  @Post("orders/:id/cancel") async cancel(
    @Headers("authorization") h: string,
    @Param("id") id: string,
  ) {
    const userId = await identity(h);
    return db.$transaction(async (t) => {
      const updated = await t.order.updateMany({
        where: {
          id,
          userId,
          status: "PENDING",
          paymentList: { method: "COD" },
        },
        data: { status: "CANCELLED" },
      });
      check(updated.count, "Không thể hủy đơn này");
      await t.payment.update({
        where: { orderId: id },
        data: { status: "CANCELLED" },
      });
      await release(t, id);
      return updated;
    });
  }
  @Post("orders/:id/return") async returns(
    @Headers("authorization") h: string,
    @Param("id") id: string,
    @Body("reason") reason: string,
  ) {
    await db.order.findFirstOrThrow({
      where: { id, userId: await identity(h), status: "DELIVERED" },
    });
    return db.return.create({
      data: { orderId: id, status: "REQUESTED", reason: str.parse(reason) },
    });
  }
  @Get("reviews/:productId")
  async reviewStatus(
    @Headers("authorization") h: string,
    @Param("productId") productId: string,
  ) {
    const userId = await identity(h);
    const existing = await db.review.findUnique({
      where: { userId_productId: { userId, productId } },
      select: reviewFields,
    });
    if (existing) return { eligible: false, existing };
    const line = await db.orderItem.findFirst({
      where: { variant: { productId }, order: { userId, status: "DELIVERED" } },
      select: { id: true },
    });
    return { eligible: !!line, existing: null };
  }
  @Post("reviews") async review(
    @Headers("authorization") h: string,
    @Body() body: unknown,
  ) {
    const userId = await identity(h),
      data = z
        .object({
          productId: str,
          rating: z.number().int().min(1).max(5),
          body: z.string().trim().min(1).max(1000),
        })
        .parse(body);
    try {
      return await db.$transaction(
        async (t) => {
          const line = await t.orderItem.findFirst({
            where: {
              variant: { productId: data.productId },
              order: { userId, status: "DELIVERED" },
            },
            select: { id: true },
          });
          check(
            line,
            "Chỉ tài khoản đã mua và nhận sản phẩm này mới được đánh giá",
          );
          return t.review.create({
            data: { ...data, userId },
            select: reviewFields,
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === "P2002"
      )
        throw new ConflictException("Bạn đã đánh giá sản phẩm này rồi.");
      throw e;
    }
  }
}
