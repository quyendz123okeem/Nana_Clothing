// Local catalog sandbox. Copy merchandise only, never accounts, orders or stock.
require("dotenv/config");
const { PrismaClient } = require("@prisma/client");
const { Client } = require("pg");
const { execFileSync } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { hash } = require("bcryptjs");
const source = new URL(process.env.DATABASE_URL);
if (
  source.hostname !== "127.0.0.1" ||
  source.pathname === "/nana_preview" ||
  process.env.NODE_ENV === "production"
)
  throw Error("Local development only");
const url = new URL(source);
url.pathname = "/nana_preview";
const env = {
  ...process.env,
  DATABASE_URL: url.href,
  JWT_SECRET: randomBytes(48).toString("hex"),
  PUBLIC_URL: "http://localhost:3200",
  PORT: "4200",
  HOST: "127.0.0.1",
  SMS_MODE: "local",
};
for (const k of Object.keys(env))
  if (/^(OPENAI_|SMTP_|CLOUDINARY_|GOOGLE_|VNP_|MOMO_|PAYOS_|SMS_URL)/.test(k))
    env[k] = "";
async function setup() {
  const c = new Client({ connectionString: source.href });
  await c.connect();
  try {
    if (
      !(await c.query("SELECT 1 FROM pg_database WHERE datname='nana_preview'"))
        .rowCount
    )
      await c.query(
        "CREATE DATABASE nana_preview TEMPLATE template0 ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C'",
      );
  } finally {
    await c.end();
  }
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    { env, stdio: "inherit" },
  );
  const real = new PrismaClient({ datasourceUrl: source.href }),
    db = new PrismaClient({ datasourceUrl: url.href });
  try {
    const { shopProduct, sizeChart } = require("../dist/api/clothing");
    const products = await real.product.findMany({
      where: {
        ...shopProduct,
        price: { gt: 0 },
        productImageList: { some: {} },
        collectionProductList: {
          some: { collection: { name: "Thiết kế NA&NA" } },
        },
      },
      include: { category: true, brand: true, productImageList: true },
    });
    if (!products.length) throw Error("Danh mục trống");
    const password = await hash(process.env.SEED_PASSWORD, 12);
    await db.$transaction(
      async (t) => {
        for (const [name, role] of [
          ["customer", "Customer"],
          ["admin", "Super Admin"],
        ]) {
          const email = name + "@nana.test";
          await t.user.upsert({
            where: { email },
            update: {},
            create: {
              email,
              name,
              password,
              verified: true,
              userRoleList: {
                create: {
                  role: {
                    connectOrCreate: {
                      where: { name: role },
                      create: { name: role },
                    },
                  },
                },
              },
            },
          });
        }
        for (const [name, value] of [
          ["shipping", "30000"],
          ["freeFrom", "699000"],
        ])
          await t.setting.upsert({
            where: { name },
            create: { name, value },
            update: {},
          });
        await t.coupon.upsert({
          where: { code: "QA10" },
          update: {},
          create: {
            code: "QA10",
            active: true,
            percent: 10,
            expires: new Date("2035-01-01"),
          },
        });
        const sizes = await Promise.all(
          sizeChart.map((s) =>
            t.size.upsert({
              where: { name: s.name },
              create: s,
              update: { guide: s.guide },
            }),
          ),
        );
        const colors = await Promise.all(
          ["Đen", "Hồng"].map((name) =>
            t.color.upsert({ where: { name }, create: { name }, update: {} }),
          ),
        );
        for (const p of products) {
          const { id, name, price, sale, description, material } = p;
          const link = (name) => ({
            connectOrCreate: { where: { name }, create: { name } },
          });
          await t.product.upsert({
            where: { id },
            update: {},
            create: {
              id,
              name,
              price,
              sale,
              description,
              material,
              category: link(p.category.name),
              brand: link(p.brand.name),
              collectionProductList: {
                create: { collection: link("Thiết kế NA&NA") },
              },
              productImageList: {
                create: p.productImageList.map(({ url }) => ({ url })),
              },
              productVariantList: {
                create: colors.flatMap((color, j) =>
                  sizes.map((size, i) => ({
                    colorId: color.id,
                    sizeId: size.id,
                    sku: id + "-" + (j ? "HONG" : "DEN") + "-" + size.name,
                    stock: i === 4 && j === 1 ? 0 : 8 + i,
                  })),
                ),
              },
            },
          });
        }
      },
      { timeout: 60000 },
    );
    console.log(
      "nana_preview",
      await db.product.count(),
      await db.productVariant.count(),
    );
  } finally {
    await Promise.all([real.$disconnect(), db.$disconnect()]);
  }
}
if (process.argv.includes("--api")) {
  Object.assign(process.env, env);
  require("../dist/api/main");
} else
  setup().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
