import type { OpenAPIObject, OperationObject } from "@nestjs/swagger";
import { z } from "zod";
import { schemas } from "./admin";
const text = { type: "string" },
  integer = { type: "integer" },
  email = { ...text, format: "email" },
  password = { ...text, format: "password", minLength: 8 },
  phone = { ...text, pattern: "^0[0-9]{9}$" };
const object = (
  properties: Record<string, unknown>,
  required = Object.keys(properties),
) => ({ type: "object", properties, required });
const items = {
  type: "array",
  items: object({
    variantId: text,
    quantity: { ...integer, minimum: 1, maximum: 50 },
  }),
};
export function describeApi(doc: OpenAPIObject) {
  const product = z.toJSONSchema(schemas.product, {
    target: "openapi-3.0",
    unrepresentable: "any",
  });
  const bodies: Record<string, any> = {
    "auth/register": object({ name: text, email, password, phone }),
    "auth/register/confirm": object({ challengeId: text, code: text }),
    "auth/admin-login": object({ email, password }),
    "auth/login": object({ email, password }),
    "auth/google": object({ credential: text }),
    "auth/code": object({
      email,
      purpose: { ...text, enum: ["reset", "verify"] },
    }),
    "auth/confirm": object({ code: text, password }, ["code"]),
    "users/me": object({ name: text }),
    "users/addresses": object({ name: text, phone, line: text }),
    wishlist: object({ productId: text }),
    cart: object({ items }),
    "coupons/quote": object({ items, code: text }, ["items"]),
    "orders/lookup": object({ id: text, email, phone }),
    "orders/{id}/return": object({ reason: text }),
    reviews: object({
      productId: text,
      rating: { ...integer, minimum: 1, maximum: 5 },
      body: { ...text, minLength: 1, maxLength: 1000 },
    }),
    "ai/chat": object({ message: text, session: text }, ["message"]),
    "admin/ai": object({ id: text }),
    "admin/upload": object({ image: text }),
    "admin/permissions": object({
      role: { ...text, enum: ["Admin", "Staff"] },
      keys: { type: "array", items: text },
    }),
    "admin/import": { type: "array", maxItems: 500, items: product },
    "admin/refund/{id}": object({ amount: integer, receipt: text }, []),
    "admin/data/{key}": {
      anyOf: [
        ...Object.values(schemas).map((s) =>
          z.toJSONSchema(s, { target: "openapi-3.0", unrepresentable: "any" }),
        ),
        object(
          {
            id: text,
            status: text,
            carrier: text,
            tracking: text,
            restock: { type: "boolean" },
          },
          ["id", "status"],
        ),
        object({ userId: text, roleId: text }),
      ],
    },
    "payments/momo": object({
      orderId: text,
      partnerCode: text,
      requestId: text,
      transId: integer,
      amount: integer,
      resultCode: integer,
      signature: text,
      message: text,
      orderInfo: text,
      orderType: text,
      payType: text,
      responseTime: integer,
      extraData: text,
    }),
    "payments/payos": object({
      signature: text,
      data: object({
        orderCode: integer,
        amount: integer,
        currency: text,
        reference: text,
        code: text,
      }),
    }),
  };
  for (const [path, route] of Object.entries(doc.paths)) {
    const key = path.replace(/^\/api\//, "");
    for (const verb of ["get", "post", "delete", "patch"] as const) {
      const op = route?.[verb] as OperationObject | undefined;
      if (!op) continue;
      op.tags = [key.split("/")[0]];
      if (verb !== "get" && bodies[key])
        op.requestBody = {
          required: true,
          content: { "application/json": { schema: bodies[key] } },
        };
      if (
        /^(admin|inventory|cart|wishlist|users|reviews|orders\/\{id\}|payments\/\{id\})/.test(
          key,
        ) ||
        (verb === "get" && ["orders", "ai/chat"].includes(key))
      )
        op.security = [{ bearer: [] }];
      if (key === "auth/refresh" || key === "auth/logout")
        op.parameters = [
          {
            name: "x-store",
            in: "header",
            required: true,
            schema: { type: "string", enum: ["1"], default: "1" },
          },
        ];
      if (["products", "ai/search"].includes(key))
        op.parameters = [
          "q",
          "category",
          "brand",
          "material",
          "size",
          "color",
          "collection",
          "min",
          "max",
          "sort",
          "page",
          "limit",
        ].map((name) => ({
          name,
          in: "query",
          required: false,
          schema: {
            type: ["min", "max", "page", "limit"].includes(name)
              ? "integer"
              : "string",
          },
        }));
      if (key === "admin/data/{key}" && verb === "post")
        op.description =
          "Tạo theo module hoặc gửi thêm id để sửa. Khi cập nhật biến thể phải kèm updatedAt mới nhất.";
      for (const [code, description] of Object.entries({
        400: "Dữ liệu không hợp lệ",
        401: "Phiên hết hạn",
        403: "Không đủ quyền",
        404: "Không tìm thấy",
        409: "Dữ liệu xung đột",
        429: "Quá giới hạn yêu cầu",
      }))
        op.responses[code] ??= { description };
    }
  }
}
