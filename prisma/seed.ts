import { groups, sizeChart, sizeNames } from "../api/clothing";
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
const db = new PrismaClient();
async function seed() {
  if (process.env.NODE_ENV === "production" || !process.env.SEED_PASSWORD)
    throw Error("Development only");
  const password = await hash(process.env.SEED_PASSWORD, 12);
  await db.$transaction(
    async (t) => {
      if (await t.product.count())
        throw Error("Use empty development database");
      await t.category.createMany({
        data: groups.map((name) => ({ name })),
        skipDuplicates: true,
      });
      for (const name of ["Customer", "Staff", "Admin", "Super Admin"])
        await t.role.create({ data: { name } });
      for (const [name, role] of [
        ["admin", "Super Admin"],
        ["customer", "Customer"],
      ]) {
        await t.user.create({
          data: {
            name,
            email: name + "@nana.test",
            password,
            verified: true,
            userRoleList: { create: { role: { connect: { name: role } } } },
          },
        });
      }
      const userId = (
        await t.user.findUniqueOrThrow({
          where: { email: "customer@nana.test" },
        })
      ).id;
      await t.setting.createMany({
        data: [
          { name: "shipping", value: "30000" },
          { name: "freeFrom", value: "699000" },
        ],
      });
      await t.banner.create({
        data: {
          url: "/banner.png",
          title: "NA&NA Clothing Collection",
          href: "#shop",
        },
      });
      await t.coupon.create({
        data: {
          code: "NANA10",
          percent: 10,
          expires: new Date(Date.now() + 365 * 86400000),
        },
      });
      const names =
        "Đầm blazer thắt eo|Sơ mi lụa cổ mở|Đầm midi cổ vuông|Quần tây ống rộng|Sơ mi trắng cổ điển|Áo thun đen form rộng|Áo khoác cổ bẻ|Quần jeans suông|Hoodie nỉ|Áo thun oversized|Áo khoác denim|Áo len cổ tròn".split(
          "|",
        );
      const colors =
        "Hồng Ngà Đen Be Trắng Đen Be Xanh Xám Trắng Xanh Kem".split(" ");
      const materials =
        "Tuytsi Lụa Cotton Tuytsi Cotton Cotton Kaki Denim Nỉ Cotton Denim Len".split(
          " ",
        );
      await t.size.createMany({ data: sizeChart });
      if (new URL(process.env.DATABASE_URL!).pathname !== "/nana_test") return;
      for (let j = 0; j < 48; j++) {
        if (j % 16 >= 12) continue;
        let i = j % 16,
          group = Math.floor(j / 16),
          collection = ["Mùa nắng", "Thu dịu", "Đông ấm"][group],
          category = groups[i % groups.length],
          price =
            ([
              689, 419, 599, 459, 399, 219, 589, 499, 429, 259, 649, 499, 569,
              249, 189, 199,
            ][i] +
              group * 20) *
            1000;
        const ref = (name: string) => ({
          connectOrCreate: { where: { name }, create: { name } },
        });
        let p = await t.product.create({
          data: {
            createdAt: new Date(Date.now() - j * 60000),
            name: names[i] + " " + ["Muse", "Studio", "Signature"][group],
            description:
              [
                "Thanh lịch đi làm, dự tiệc",
                "Phong cách tối giản đi làm, đi chơi",
                "Phong cách Hàn Quốc đi học, đi chơi",
              ][Math.floor(i / 4)] +
              ([6, 8, 10, 11].includes(i) ? ", giữ ấm thời tiết lạnh" : ""),
            price,
            sale: j % 4 === 1 ? price - 50000 : null,
            material: materials[i],
            category: ref(category),
            brand: ref("NA&NA"),
            collectionProductList: { create: { collection: ref(collection) } },
            productImageList: { create: { url: "/p" + i + ".webp" } },
            productVariantList: {
              create: [
                colors[i],
                colors[i] === "Đen" ? "Trắng" : "Đen",
              ].flatMap((c, k) =>
                sizeNames.map((s) => ({
                  sku: "NA-" + j + "-" + k + s,
                  stock: 15,
                  size: { connect: { name: s } },
                  color: ref(c),
                })),
              ),
            },
          },
          include: { productVariantList: true },
        });
        if (j < 12) {
          const variantId = p.productVariantList[0].id,
            total = p.sale ?? price;
          await t.productVariant.update({
            where: { id: variantId },
            data: { stock: { decrement: 1 } },
          });
          await t.order.create({
            data: {
              createdAt: new Date(Date.now() - j * 86400000),
              name: "Khách mẫu",
              email: "customer@nana.test",
              userId,
              line: "Hà Nội",
              phone: "0900000000",
              total,
              shipping: 0,
              discount: 0,
              status: "DELIVERED",
              paymentList: {
                create: { amount: total, method: "COD", status: "PAID" },
              },
              orderItemList: {
                create: { variantId, price: total, title: p.name, quantity: 1 },
              },
            },
          });
          await t.review.create({
            data: {
              userId,
              productId: p.id,
              rating: 5,
              body: "Đúng mô tả, đóng gói cẩn thận.",
            },
          });
        }
      }
    },
    { timeout: 60000 },
  );
}
seed().finally(() => db.$disconnect());
