import { shopProduct } from "./clothing";
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { JwtService } from "@nestjs/jwt";
import {
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { randomBytes, createHash } from "crypto";
import { createTransport } from "nodemailer";
import { z } from "zod";
export const db = new PrismaClient(),
  env = process.env;
export const jwt = new JwtService({
  secret: z.string().min(32).parse(env.JWT_SECRET),
});
export const token = () => randomBytes(36).toString("hex"),
  digest = (s: string) => createHash("sha256").update(s).digest("hex");
export const str = z.string().trim().min(1).max(300),
  quantity = z.number().int().min(1).max(50);
export const address = z.object({
  name: str,
  phone: z.string().regex(/^0\d{9}$/),
  line: str,
});
export async function identity(header?: string) {
  try {
    return jwt.verify(header?.split(" ")[1] || "").sub as string;
  } catch {
    throw new UnauthorizedException();
  }
}
export async function profile(header: string, admin = false) {
  const id = await identity(header);
  const user = await db.user.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      phoneVerifiedAt: true,
      verified: true,
      addressList: true,
      wishlistList: { where: { product: shopProduct } },
      userRoleList: { include: { role: true } },
    },
  });
  const roles = user.userRoleList.map((x) => x.role.name);
  if (
    admin &&
    !roles.some((x) => ["Staff", "Admin", "Super Admin"].includes(x))
  )
    throw new ForbiddenException();
  return { ...user, roles };
}
export async function mail(to: string, subject: string, text: string) {
  if (!env.SMTP_URL)
    throw new ServiceUnavailableException("Email chưa được cấu hình");
  await createTransport(env.SMTP_URL).sendMail({
    from: env.MAIL_FROM,
    to,
    subject,
    text,
  });
}
export function check(valid: unknown, message: string): asserts valid {
  if (!valid) throw new BadRequestException(message);
}
export const photoOrder = [
  { createdAt: "asc" as const },
  { id: "asc" as const },
];
export const reviewFields = {
  id: true,
  createdAt: true,
  body: true,
  rating: true,
  user: { select: { name: true } },
} as const;
export const include = {
  category: true,
  brand: true,
  collectionProductList: { include: { collection: true } },
  productImageList: { orderBy: photoOrder },
  productVariantList: { include: { color: true, size: true } },
  reviewList: {
    select: reviewFields,
    orderBy: { createdAt: "desc" },
  },
} as const;
