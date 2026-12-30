import { sortPhotos } from "./photos";
import { shopProduct } from "./clothing";
import {
  groups as allowedGroups,
  activeCollection,
  bySize,
  clothingCategory,
  clothingSize,
  sizeNames,
} from "./clothing";
import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  Headers,
  Query,
  ForbiddenException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { db, profile, str, check, include, env } from "./core";
import { v2 as cloud } from "cloudinary";
import { release } from "./payments";
import { z } from "zod";
const number = z.number().int().nonnegative().max(1000000000);
const named = z.object({ name: str });
const image = str.max(2000).regex(/^(https:\/\/|\/[a-z0-9])/i);
export const schemas: Record<string, z.ZodType<any>> = {
  category: named.extend({
    name: str.refine(
      (name) => allowedGroups.includes(name),
      "Danh mục không được hỗ trợ",
    ),
  }),
  brand: named,
  size: named.extend({ name: z.enum(sizeNames), guide: str.optional() }),
  color: named,
  collection: named,
  collectionProduct: z.object({ productId: str, collectionId: str }),
  banner: z.object({ url: image, href: str.regex(/^[#/]/), title: str }),
  coupon: z.object({
    code: str.toUpperCase(),
    percent: number.max(99),
    expires: z.coerce.date(),
    active: z.boolean(),
  }),
  product: named
    .extend({
      material: str,
      description: str.max(4000),
      price: number.positive(),
      sale: number.positive().nullable(),
      categoryId: str,
      brandId: str,
      deleted: z.boolean().optional(),
    })
    .refine((p) => !p.sale || p.sale < p.price),
  productImage: z.object({ productId: str, url: image }),
  productVariant: z.object({
    sku: str,
    productId: str,
    sizeId: str,
    colorId: str,
    stock: number,
  }),
  setting: z.union([
    z.object({
      name: z.enum(["intro", "policy", "contact", "privacy"]),
      value: str.max(4000),
    }),
    z.object({
      name: z.enum(["shipping", "freeFrom"]),
      value: z.string().regex(/^\d{1,8}$/),
    }),
  ]),
};
const records = [
  "order",
  "user",
  "payment",
  "return",
  "inventoryTransaction",
  "review",
  "auditLog",
  "role",
  "userRole",
  "paymentTransaction",
  "shipment",
];
const modules = [...Object.keys(schemas), ...records];
const editable = [...Object.keys(schemas), "order", "return", "review"];
async function writes(roles: string[]) {
  if (roles.includes("Super Admin")) return [...editable, "userRole"];
  const role = roles.includes("Admin") ? "Admin" : "Staff";
  const configured = await db.rolePermission.findMany({
    where: {
      role: { name: role },
      permission: { name: { startsWith: "write:" } },
    },
    include: { permission: true },
  });
  return configured.length
    ? configured
        .map((x) => x.permission.name.slice(6))
        .filter((k) => editable.includes(k))
    : role === "Admin"
      ? editable
      : ["order", "return", "productVariant"];
}
export async function guard(h: string, key: string, write = false) {
  const u = await profile(h, true);
  check(modules.includes(key), "Không có module này");
  if (write && !(await writes(u.roles)).includes(key))
    throw new ForbiddenException("Không có quyền chỉnh sửa mục này");
  return u.id;
}
@Controller()
export class Admin {
  @Post("admin/permissions") async permissions(
    @Headers("authorization") h: string,
    @Body() body: unknown,
  ) {
    const u = await profile(h, true);
    if (!u.roles.includes("Super Admin")) throw new ForbiddenException();
    const { role, keys } = z
      .object({
        role: z.enum(["Admin", "Staff"]),
        keys: z.array(str).max(editable.length),
      })
      .parse(body);
    check(
      keys.every((k) => editable.includes(k)),
      "Quyền không hợp lệ",
    );
    return db.$transaction(async (t) => {
      const { id: roleId } = await t.role.findUniqueOrThrow({
        where: { name: role },
      });
      await t.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${roleId},0))`;
      await t.rolePermission.deleteMany({
        where: { roleId, permission: { name: { startsWith: "write:" } } },
      });
      for (const key of new Set(["configured", ...keys])) {
        const name = "write:" + key;
        const p = await t.permission.upsert({
          where: { name },
          create: { name },
          update: {},
        });
        await t.rolePermission.create({ data: { roleId, permissionId: p.id } });
      }
      return t.auditLog.create({
        data: {
          userId: u.id,
          action: "PERMISSIONS " + role,
          target: keys.join(","),
        },
      });
    });
  }
  @Get("admin/options") async options(@Headers("authorization") h: string) {
    const u = await profile(h, true);
    const select = { name: true, id: true };
    const [categoryId, brandId, sizeId, colorId, productId, collectionId] =
      await Promise.all([
        db.category.findMany({ select, where: clothingCategory }),
        db.brand.findMany({ select }),
        db.size.findMany({ select, where: clothingSize }),
        db.color.findMany({ select }),
        db.product.findMany({ select, where: shopProduct }),
        db.collection.findMany({ select, where: activeCollection }),
      ]);
    return {
      categoryId,
      brandId,
      sizeId: sizeId.sort(bySize),
      colorId,
      productId,
      collectionId,
      ...(u.roles.includes("Super Admin")
        ? {
            userId: await db.user.findMany({
              select: { ...select, email: true },
            }),
            roleId: await db.role.findMany({ select }),
          }
        : {}),
    };
  }
  @Post("admin/stock")
  async stock(@Headers("authorization") h: string, @Body() body: unknown) {
    const userId = await guard(h, "productVariant", true);
    const { productId, changes } = z
      .object({
        productId: str,
        changes: z
          .array(
            z.object({
              color: str
                .max(60)
                .transform((c) => c.normalize("NFC").replace(/\s+/g, " ")),
              size: z.enum(sizeNames),
              stock: number.max(1000000),
              updatedAt: z.iso.datetime().nullable(),
            }),
          )
          .min(1)
          .max(250),
      })
      .parse(body);
    const canCreate = (await writes((await profile(h, true)).roles)).includes(
      "color",
    );
    const normalize = (name: string) =>
      name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
    return db.$transaction(
      async (t) => {
        const product = await t.product.findFirst({
          where: { id: productId, ...shopProduct },
          select: { id: true },
        });
        check(product, "Sản phẩm không tồn tại hoặc đang ẩn");
        const sizes = await t.size.findMany({ where: clothingSize });
        const colors = new Map(
          (await t.color.findMany()).map((c) => [normalize(c.name), c]),
        );
        const seen = new Set<string>();
        const stale =
          "Tồn kho đã thay đổi. Hãy tải lại trang để xem số lượng mới trước khi sửa.";
        const log = [];
        for (const change of changes) {
          const name = normalize(change.color);
          const size = sizes.find((s) => s.name === change.size);
          check(size, "Chưa thiết lập size " + change.size);
          const key = name + "|" + size.id;
          check(!seen.has(key), "Trùng màu và size trong bảng tồn kho");
          seen.add(key);
          let color = colors.get(name);
          if (!color) {
            if (!canCreate)
              throw new ForbiddenException("Bạn chưa có quyền tạo màu mới");
            color = await t.color.create({ data: { name: change.color } });
            colors.set(name, color);
          }
          const ids = { productId, colorId: color.id, sizeId: size.id };
          const old = await t.productVariant.findUnique({
            where: { productId_colorId_sizeId: ids },
          });
          check(
            (old?.updatedAt.toISOString() ?? null) === change.updatedAt,
            stale,
          );
          if (old?.stock === change.stock) continue;
          let variantId;
          if (old) {
            const result = await t.productVariant.updateMany({
              where: { id: old.id, updatedAt: old.updatedAt, stock: old.stock },
              data: { stock: change.stock },
            });
            check(result.count === 1, stale);
            variantId = old.id;
          } else {
            const created = await t.productVariant.create({
              data: {
                ...ids,
                stock: change.stock,
                sku: productId + "-" + color.id + "-" + size.name,
              },
            });
            variantId = created.id;
          }
          log.push({
            variantId,
            delta: change.stock - (old?.stock ?? 0),
            reason: "Quản trị " + userId,
          });
        }
        if (log.length) {
          await t.inventoryTransaction.createMany({ data: log });
          await t.auditLog.create({
            data: { userId, action: "SAVE stock", target: productId },
          });
        }
        const result = await t.productVariant.aggregate({
          where: { productId },
          _sum: { stock: true },
        });
        return { total: result._sum.stock ?? 0, changed: log.length };
      },
      { timeout: 15000 },
    );
  }

  @Post("admin/import") async importProducts(
    @Headers("authorization") h: string,
    @Body() raw: unknown,
  ) {
    const userId = await guard(h, "product", true);
    const rows = z
      .array(z.record(z.string(), z.unknown()))
      .min(1)
      .max(500)
      .parse(raw);
    return db.$transaction(
      async (t) => {
        const ids = new Set<string>();
        for (const [i, row] of rows.entries()) {
          const parsed = schemas.product.safeParse(row);
          check(
            parsed.success,
            "Dòng " +
              (i + 2) +
              " không hợp lệ. Kiểm tra giá, danh mục và thông tin sản phẩm.",
          );
          check(
            await t.category.findFirst({
              where: { id: parsed.data.categoryId, ...clothingCategory },
            }),
            "Danh mục không được hỗ trợ ở dòng " + (i + 2),
          );
          const id = str.optional().parse(row.id);
          if (id) {
            check(!ids.has(id), "ID bị trùng ở dòng " + (i + 2));
            ids.add(id);
            await t.product.update({ where: { id }, data: parsed.data });
            await t.productEmbedding.deleteMany({ where: { productId: id } });
          } else await t.product.create({ data: parsed.data });
        }
        await t.auditLog.create({
          data: {
            userId,
            action: "IMPORT product",
            target: String(rows.length),
          },
        });
        return { count: rows.length };
      },
      { timeout: 60000 },
    );
  }
  @Get("inventory") async inventory(@Headers("authorization") h: string) {
    await profile(h, true);
    return db.productVariant.findMany({
      where: { product: shopProduct },
      orderBy: { stock: "asc" },
      take: 100,
    });
  }
  @Get("admin/dashboard") async dashboard(@Headers("authorization") h: string) {
    const u = await profile(h, true);
    const [orders, customers, products, low, top] = await Promise.all([
      db.order.findMany({
        orderBy: { createdAt: "desc" },
        include: { paymentList: true, shipmentList: true, orderItemList: true },
      }),
      db.user.count({
        where: { userRoleList: { some: { role: { name: "Customer" } } } },
      }),
      db.product.count({ where: shopProduct }),
      db.productVariant.findMany({
        where: { stock: { lt: 5 }, product: shopProduct },
        take: 30,
      }),
      db.orderItem.groupBy({
        by: ["title"],
        where: { order: { status: "DELIVERED" } },
        _sum: { quantity: true },
        orderBy: { _sum: { quantity: "desc" } },
        take: 5,
      }),
    ]);
    return {
      modules,
      orders,
      customers,
      products,
      low,
      top,
      writable: await writes(u.roles),
      ...(u.roles.includes("Super Admin")
        ? {
            editable,
            matrix: {
              Admin: await writes(["Admin"]),
              Staff: await writes(["Staff"]),
            },
          }
        : {}),
    };
  }
  @Post("admin/upload") async upload(
    @Headers("authorization") h: string,
    @Body("image") raw: string,
  ) {
    await guard(h, "product", true);
    if (!env.CLOUDINARY_URL)
      throw new ServiceUnavailableException("Chưa cấu hình Cloudinary");
    const { secure_url } = await cloud.uploader.upload(
      z
        .string()
        .max(5000000)
        .regex(/^data:image\/(png|jpeg|webp);base64,/)
        .parse(raw),
      { folder: "nana", resource_type: "image" },
    );
    return { url: secure_url };
  }
  @Get("admin/product-groups")
  async productGroups(@Headers("authorization") h: string) {
    await guard(h, "product");
    const groups = await db.category.findMany({
      where: clothingCategory,
      select: {
        id: true,
        name: true,
        _count: { select: { productList: true } },
      },
    });
    // The Excel staging schema is optional on fresh installations.
    const [schema] = await db.$queryRaw<{ ready: boolean }[]>`
      SELECT to_regclass('catalog_import.preview') IS NOT NULL
        AND to_regclass('catalog_import.danh_sach_san_pham') IS NOT NULL AS ready`;
    const drafts = schema.ready
      ? await db.$queryRaw`
      SELECT p.code AS id, s.source->>'name' AS name,
        COALESCE(s.source->>'group', 'Váy Đầm') AS category,
        s.source->>'price' AS raw_price, p.urls
      FROM catalog_import.preview p
      LEFT JOIN catalog_import.danh_sach_san_pham s ON s.code=p.code
      WHERE NOT EXISTS (SELECT 1 FROM "Product" WHERE id=p.code)
      ORDER BY p.code`
      : [];
    return { groups, drafts };
  }
  @Get("admin/data/:key") async list(
    @Headers("authorization") h: string,
    @Param("key") key: string,
    @Query("page") page = "1",
    @Query("q") q = "",
    @Query("categoryId") categoryId?: string,
  ) {
    await guard(h, key);
    const namedRef = { select: { name: true } };
    const orderRef = { select: { name: true, status: true } };
    const options: Record<string, object> = {
      productImage: { include: { product: namedRef } },
      collectionProduct: {
        include: { product: namedRef, collection: namedRef },
      },
      review: { include: { user: namedRef, product: namedRef } },
      userRole: { include: { user: namedRef, role: namedRef } },
      auditLog: { include: { user: namedRef } },
      inventoryTransaction: {
        include: {
          variant: {
            select: {
              sku: true,
              product: namedRef,
              color: namedRef,
              size: namedRef,
            },
          },
        },
      },
      shipment: { include: { order: orderRef } },
      payment: { include: { order: orderRef } },
      paymentTransaction: {
        include: { payment: { select: { orderId: true, method: true } } },
      },
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          verified: true,
          createdAt: true,
          updatedAt: true,
          userRoleList: { include: { role: true } },
        },
      },
      order: {
        include: { orderItemList: true, paymentList: true, shipmentList: true },
      },
      return: {
        include: {
          order: { include: { paymentList: true, orderItemList: true } },
        },
      },
      product: {
        include: {
          ...include,
          productImageList: {
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          },
        },
      },
      productVariant: { include: { size: true, color: true, product: true } },
    };
    const field =
      key === "productVariant"
        ? "sku"
        : key === "coupon"
          ? "code"
          : [
                "product",
                "category",
                "brand",
                "user",
                "collection",
                "size",
                "color",
              ].includes(key)
            ? "name"
            : "id";
    const records = await (db as any)[key].findMany({
      ...options[key],
      where: {
        ...(key === "product" ? { category: clothingCategory } : {}),
        ...(["productImage", "productVariant", "collectionProduct"].includes(
          key,
        )
          ? { product: { category: clothingCategory } }
          : {}),
        ...(key === "size"
          ? { AND: clothingSize }
          : key === "category"
            ? { AND: clothingCategory }
            : key === "collection"
              ? { AND: activeCollection }
              : {}),
        ...(key === "product" && categoryId
          ? { categoryId: str.parse(categoryId) }
          : {}),
        [field]: {
          contains: z.string().max(100).parse(q).trim(),
          mode: "insensitive",
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: 25,
      skip: 25 * (z.coerce.number().int().positive().parse(page) - 1),
    });
    if (key === "product") return records.map(sortPhotos);
    return key === "size" ? records.sort(bySize) : records;
  }
  @Post("admin/data/:key") async save(
    @Headers("authorization") h: string,
    @Param("key") key: string,
    @Body() body: any,
  ) {
    const userId = await guard(h, key, true),
      id = str.optional().parse(body.id);
    return db.$transaction(async (t) => {
      let result;
      if (key === "userRole") {
        check(
          (await profile(h)).roles.includes("Super Admin") &&
            body.userId !== userId,
          "Cần Super Admin khác",
        );
        result = await t.userRole.create({
          data: z.object({ userId: str, roleId: str }).parse(body),
        });
      } else if (key === "order") {
        check(id, "Thiếu đơn");
        const status = z
          .enum(["CONFIRMED", "SHIPPED", "DELIVERED"])
          .parse(body.status);
        const previous = {
          CONFIRMED: "PENDING",
          SHIPPED: "CONFIRMED",
          DELIVERED: "SHIPPED",
        }[status];
        const order = await t.order.findUniqueOrThrow({
          where: { id },
          include: { paymentList: true },
        });
        check(
          order.paymentList?.method === "COD" ||
            order.paymentList?.status === "PAID",
          "Chờ xác minh giao dịch",
        );
        result = await t.order.update({
          where: { id, status: previous },
          data: { status },
        });
        if (status === "SHIPPED")
          await t.shipment.create({
            data: {
              orderId: id,
              status,
              carrier: str.parse(body.carrier),
              tracking: str.parse(body.tracking),
            },
          });
        if (status === "DELIVERED")
          await t.shipment.updateMany({
            where: { orderId: id },
            data: { status },
          });
        if (order.userId)
          await t.notification.create({
            data: { userId: order.userId, body: "Đơn " + id + " · " + status },
          });
        if (status === "DELIVERED" && order.paymentList?.method === "COD")
          await t.payment.update({
            where: { orderId: id },
            data: {
              status: "PAID",
              paymentTransactionList: {
                create: {
                  reference: "COD:" + id,
                  amount: order.total,
                  status: "PAID",
                },
              },
            },
          });
      } else if (key === "return") {
        check(id, "Thiếu yêu cầu");
        const status = z
          .enum(["APPROVED", "REJECTED", "RECEIVED"])
          .parse(body.status);
        const received = status === "RECEIVED";
        result = await t.return.update({
          where: { id, status: received ? "APPROVED" : "REQUESTED" },
          data: {
            status,
            ...(received
              ? {
                  receivedAt: new Date(),
                  restocked: z.boolean().parse(body.restock),
                }
              : {}),
          },
        });
        if (received) {
          await t.order.update({
            where: { id: result.orderId, status: "DELIVERED" },
            data: { status: "RETURNED" },
          });
          if (result.restocked) await release(t, result.orderId);
        }
        const owner = await t.order.findUniqueOrThrow({
          where: { id: result.orderId },
        });
        if (owner.userId)
          await t.notification.create({
            data: {
              userId: owner.userId,
              body: "Trả hàng " + owner.id + " · " + status,
            },
          });
      } else {
        check(Object.hasOwn(schemas, key), "Chỉ đọc");
        const data = schemas[key].parse(body);
        if (key === "product")
          check(
            await t.category.findFirst({
              where: { id: data.categoryId, ...clothingCategory },
            }),
            "Danh mục không được hỗ trợ",
          );
        if (key === "productVariant")
          check(
            await t.size.findFirst({
              where: { id: data.sizeId, ...clothingSize },
            }),
            "Kích cỡ không được hỗ trợ",
          );
        const old =
          id && key === "productVariant"
            ? await t.productVariant.findUniqueOrThrow({ where: { id } })
            : null;
        if (old)
          check(
            old.productId === data.productId &&
              old.sizeId === data.sizeId &&
              old.colorId === data.colorId,
            "Không đổi định danh biến thể",
          );
        result = id
          ? await (t as any)[key].update({
              where: {
                id,
                ...(old
                  ? { updatedAt: z.coerce.date().parse(body.updatedAt) }
                  : {}),
              },
              data,
            })
          : await (t as any)[key].create({ data });
        if (key === "productVariant")
          await t.inventoryTransaction.create({
            data: {
              variantId: result.id,
              delta: data.stock - (old?.stock || 0),
              reason: "Quản trị " + userId,
            },
          });
        if (key === "product" && id)
          await t.productEmbedding.deleteMany({ where: { productId: id } });
      }
      await t.auditLog.create({
        data: { userId, action: "SAVE " + key, target: result.id },
      });
      return result;
    });
  }
  @Delete("admin/data/:key/:id") async remove(
    @Headers("authorization") h: string,
    @Param("key") key: string,
    @Param("id") id: string,
  ) {
    const userId = await guard(h, key, true);
    check(
      (Object.hasOwn(schemas, key) &&
        !["setting", "productVariant"].includes(key)) ||
        key === "review" ||
        key === "userRole",
      "Không xóa được",
    );
    if (key === "userRole")
      check(
        (await profile(h)).roles.includes("Super Admin") &&
          (await db.userRole.findUniqueOrThrow({ where: { id } })).userId !==
            userId,
        "Không đủ quyền",
      );
    return db.$transaction(async (t) => {
      if (key === "product")
        await t.product.update({ where: { id }, data: { deleted: true } });
      else await (t as any)[key].delete({ where: { id } });
      return t.auditLog.create({
        data: { userId, action: "DELETE " + key, target: id },
      });
    });
  }
}
