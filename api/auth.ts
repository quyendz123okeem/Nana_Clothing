import { shopProduct } from "./clothing";
import {
  Res,
  ForbiddenException,
  Controller,
  Post,
  Get,
  Body,
  Headers,
  Patch,
  UnauthorizedException,
  ServiceUnavailableException,
  Delete,
  Param,
} from "@nestjs/common";
import {
  db,
  env,
  profile,
  identity,
  token,
  digest,
  jwt,
  str,
  address,
  check,
  mail,
} from "./core";
import { z } from "zod";
import { Throttle } from "@nestjs/throttler";
import { hash, compare } from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
const credentials = z.object({
  email: z.email().toLowerCase(),
  password: z
    .string()
    .min(8)
    .max(72)
    .refine((p) => Buffer.byteLength(p) <= 72),
});
const roles = { create: { role: { connect: { name: "Customer" } } } };
import type { Response } from "express";
import { parse } from "cookie";
import { beginSignup, completeSignup } from "./signup";
const options = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: !!env.PUBLIC_URL?.startsWith("https://"),
  path: "/api/auth",
};
function refreshValue(header: string, csrf: string) {
  if (csrf !== "1") throw new ForbiddenException();
  const value = parse(header || "").nana_refresh;
  if (!value) throw new UnauthorizedException();
  return value;
}
async function issue(userId: string, res: Response) {
  const refresh = token();
  await db.refreshToken.create({
    data: {
      userId,
      hash: digest(refresh),
      expires: new Date(Date.now() + 604800000),
    },
  });
  res.cookie("nana_refresh", refresh, { ...options, maxAge: 604800000 });
  return { access: jwt.sign({ sub: userId }, { expiresIn: "15m" }) };
}
@Controller()
export class Auth {
  @Post("auth/register")
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  async register(@Body() body: unknown) {
    const input = credentials
      .extend({ name: str, phone: z.unknown() })
      .parse(body);
    return beginSignup(input, input.phone);
  }
  @Post("auth/register/confirm")
  @Throttle({ default: { limit: 12, ttl: 60000 } })
  async finish(
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ) {
    return issue(await completeSignup(body), res);
  }
  @Post("auth/admin-login")
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  async adminLogin(
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ) {
    const { email, password } = credentials.parse(body);
    const u = await db.user.findUnique({
      where: { email },
      include: { userRoleList: { include: { role: true } } },
    });
    if (!u?.password || !(await compare(password, u.password)))
      throw new UnauthorizedException("Sai email hoặc mật khẩu");
    if (
      !u.userRoleList.some((x) =>
        ["Admin", "Super Admin", "Staff"].includes(x.role.name),
      )
    )
      throw new ForbiddenException("Tài khoản này không có quyền quản trị.");
    return issue(u.id, res);
  }
  @Post("auth/login")
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  async login(
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ) {
    const { email, password } = credentials.parse(body),
      u = await db.user.findUnique({ where: { email } });
    if (!u?.password || !(await compare(password, u.password)))
      throw new UnauthorizedException("Sai email hoặc mật khẩu");
    return issue(u.id, res);
  }
  @Post("auth/google") async google(
    @Res({ passthrough: true }) res: Response,
    @Body("credential") raw: string,
  ) {
    if (!env.GOOGLE_CLIENT_ID) throw new ServiceUnavailableException();
    const p = (
      await new OAuth2Client().verifyIdToken({
        idToken: z.string().min(1).max(5000).parse(raw),
        audience: env.GOOGLE_CLIENT_ID,
      })
    ).getPayload();
    check(p?.email_verified && p.email, "Google chưa xác minh");
    const email = p.email.toLowerCase();
    const existing = await db.user.findUnique({ where: { email } });
    check(
      !existing || existing.verified,
      "Hãy xác minh tài khoản có sẵn trước khi liên kết",
    );
    return issue(
      existing?.id ??
        (
          await db.user.create({
            data: {
              name: p.name || email,
              email,
              verified: true,
              userRoleList: roles,
            },
          })
        ).id,
      res,
    );
  }
  @Post("auth/refresh") async refresh(
    @Headers("cookie") header: string,
    @Headers("x-store") csrf: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const value = refreshValue(header, csrf);
    const hash = digest(str.parse(value)),
      r = await db.refreshToken.findUnique({ where: { hash } });
    if (
      !r ||
      !(
        await db.refreshToken.deleteMany({
          where: { hash, expires: { gt: new Date() } },
        })
      ).count
    )
      throw new UnauthorizedException();
    return issue(r.userId, res);
  }
  @Post("auth/logout") logout(
    @Headers("cookie") header: string,
    @Headers("x-store") csrf: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.clearCookie("nana_refresh", options);
    if (!parse(header || "").nana_refresh) return { count: 0 };
    const value = refreshValue(header, csrf);
    return db.refreshToken.deleteMany({
      where: { hash: digest(str.parse(value)) },
    });
  }
  @Post("auth/code")
  @Throttle({ default: { limit: 4, ttl: 60000 } })
  async code(@Body() body: unknown) {
    if (!env.SMTP_URL)
      throw new ServiceUnavailableException("SMTP chưa cấu hình");
    const { email, purpose } = z
      .object({
        email: z.email().toLowerCase(),
        purpose: z.enum(["reset", "verify"]),
      })
      .parse(body);
    const user = await db.user.findUnique({ where: { email } });
    if (user) {
      const value = token();
      await db.accountToken.create({
        data: {
          userId: user.id,
          hash: digest(value),
          purpose,
          expires: new Date(Date.now() + 900000),
        },
      });
      await mail(
        email,
        purpose === "reset" ? "Đặt lại mật khẩu" : "Xác minh email",
        "Mã hiệu lực 15 phút: " + value,
      );
    }
    return { ok: true };
  }
  @Post("auth/confirm") async confirm(@Body() body: unknown) {
    const { code, password } = z
      .object({ code: str, password: credentials.shape.password.optional() })
      .parse(body);
    await db.$transaction(async (t) => {
      const r = await t.accountToken.delete({ where: { hash: digest(code) } });
      check(r.expires > new Date(), "Mã hết hạn");
      const reset = r.purpose === "reset";
      if (reset) {
        check(password, "Cần mật khẩu mới");
        await t.refreshToken.deleteMany({ where: { userId: r.userId } });
      }
      await t.user.update({
        where: { id: r.userId },
        data: reset
          ? { password: await hash(password!, 12) }
          : { verified: true },
      });
    });
    return { ok: true };
  }
  @Get("users/me") me(@Headers("authorization") h: string) {
    return profile(h);
  }
  @Patch("users/me") async edit(
    @Headers("authorization") h: string,
    @Body("name") name: string,
  ) {
    return db.user.update({
      where: { id: await identity(h) },
      data: { name: str.parse(name) },
      select: { name: true },
    });
  }
  @Post("users/addresses") async add(
    @Headers("authorization") h: string,
    @Body() body: unknown,
  ) {
    return db.address.create({
      data: { userId: await identity(h), ...address.parse(body) },
    });
  }
  @Delete("users/addresses/:id") async remove(
    @Headers("authorization") h: string,
    @Param("id") id: string,
  ) {
    return db.address.deleteMany({ where: { id, userId: await identity(h) } });
  }
  @Get("wishlist") async wishes(@Headers("authorization") h: string) {
    return db.wishlist.findMany({
      where: { userId: await identity(h), product: shopProduct },
    });
  }
  @Post("wishlist") async wish(
    @Headers("authorization") h: string,
    @Body("productId") p: string,
  ) {
    const data = { userId: await identity(h), productId: str.parse(p) };
    if ((await db.wishlist.deleteMany({ where: data })).count)
      return { saved: false };
    check(
      await db.product.findFirst({
        where: { id: data.productId, ...shopProduct },
      }),
      "Sản phẩm không có trong cửa hàng",
    );
    await db.wishlist.create({ data });
    return { saved: true };
  }
}
