import { groups, sizeChart } from "../api/clothing";
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
import { z } from "zod";
const db = new PrismaClient();
async function start() {
  const email = z.email().toLowerCase().parse(process.env.ADMIN_EMAIL);
  const password = await hash(
    z.string().min(16).max(64).parse(process.env.ADMIN_PASSWORD),
    12,
  );
  await db.$transaction(async (t) => {
    await t.size.createMany({ data: sizeChart, skipDuplicates: true });
    await t.category.createMany({
      data: groups.map((name) => ({ name })),
      skipDuplicates: true,
    });
    for (const name of ["Customer", "Staff", "Admin", "Super Admin"])
      await t.role.upsert({ where: { name }, update: {}, create: { name } });
    for (const [name, value] of [
      ["shipping", "30000"],
      ["freeFrom", "699000"],
    ])
      await t.setting.upsert({
        where: { name },
        update: {},
        create: { name, value },
      });
    if (
      !(await t.userRole.count({ where: { role: { name: "Super Admin" } } }))
    ) {
      await t.user.create({
        data: {
          email,
          name: "Quản trị",
          password,
          userRoleList: {
            create: { role: { connect: { name: "Super Admin" } } },
          },
        },
      });
    }
  });
}
start().finally(() => db.$disconnect());
