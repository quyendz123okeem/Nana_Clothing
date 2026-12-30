require("dotenv/config");
const { Client } = require("pg");
const { execFileSync } = require("child_process");
async function setup() {
  const url = new URL(process.env.DATABASE_URL);
  if (url.hostname !== "127.0.0.1" || process.env.NODE_ENV === "production")
    throw Error("Local development only");
  const c = new Client({ connectionString: url.href });
  await c.connect();
  if (
    !(await c.query("SELECT 1 FROM pg_database WHERE datname='nana_test'"))
      .rowCount
  )
    await c.query(
      "CREATE DATABASE nana_test TEMPLATE template0 ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C'",
    );
  await c.end();
  url.pathname = "/nana_test";
  process.env.DATABASE_URL = url.href;
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    { stdio: "inherit" },
  );
  const db = new (require("@prisma/client").PrismaClient)();
  if (!(await db.product.count()))
    execFileSync(process.execPath, ["dist/prisma/seed.js"], {
      stdio: "inherit",
    });
  await require("../dist/prisma/configure-clothing").configureClothing(db);
  // Older nana_test databases used gender labels. Match only the isolated seed SKUs.
  const { groups } = require("../dist/api/groups");
  if (new URL(process.env.DATABASE_URL).pathname !== "/nana_test")
    throw Error("Test DB only");
  const old = await db.product.findMany({
    where: {
      category: { name: { in: ["Nam", "Nữ", "Unisex"] } },
      productVariantList: { some: { sku: { startsWith: "NA-" } } },
    },
    include: { productVariantList: { select: { sku: true } } },
  });
  for (const product of old) {
    const match = /^NA-(\d+)-[01](S|M|L|XL|2XL)$/.exec(
      product.productVariantList[0]?.sku,
    );
    if (!match || Number(match[1]) >= 48 || Number(match[1]) % 16 >= 12)
      continue;
    const name = groups[Number(match[1]) % groups.length];
    await db.product.update({
      where: { id: product.id },
      data: {
        category: { connectOrCreate: { where: { name }, create: { name } } },
      },
    });
  }
  await db.$disconnect();
}
setup();
