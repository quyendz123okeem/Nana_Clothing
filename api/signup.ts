import { HttpException, ServiceUnavailableException } from "@nestjs/common";
import { randomInt, createHmac } from "node:crypto";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { hash } from "bcryptjs";
import { z } from "zod";
import { db, env, check, str } from "./core";
const minutes = 5;
const local =
  env.SMS_MODE === "local" &&
  env.NODE_ENV !== "production" &&
  (!env.HOST || env.HOST === "127.0.0.1") &&
  new URL(env.DATABASE_URL!).hostname === "127.0.0.1";
const phone = z
  .string()
  .transform((s) => s.replace(/[\s.()-]/g, "").replace(/^\+84/, "0"))
  .pipe(z.string().regex(/^0[35789]\d{8}$/));
const e164 = (s: string) => "+84" + s.slice(1);
const otpHash = (id: string, code: string) =>
  createHmac("sha256", env.JWT_SECRET!)
    .update("signup:" + id + ":" + code)
    .digest("hex");
const pathFor = (id: string) => ".sms-dev/" + id + ".txt";
const discard = (id: string) => unlink(pathFor(id)).catch(() => {});
async function verifyApi(endpoint: string, form: Record<string, string>) {
  const {
    TWILIO_ACCOUNT_SID: sid,
    TWILIO_AUTH_TOKEN: key,
    TWILIO_VERIFY_SERVICE_SID: service,
  } = env;
  if (env.SMS_MODE !== "twilio" || !sid || !key || !service)
    throw new ServiceUnavailableException(
      "Chưa cấu hình gửi SMS. Vui lòng liên hệ cửa hàng.",
    );
  try {
    const r = await fetch(
      "https://verify.twilio.com/v2/Services/" +
        encodeURIComponent(service) +
        "/" +
        endpoint,
      {
        method: "POST",
        headers: {
          Authorization:
            "Basic " + Buffer.from(sid + ":" + key).toString("base64"),
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams(form),
        signal: AbortSignal.timeout(12000),
        redirect: "error",
      },
    );
    if (r.status === 429)
      throw new HttpException(
        "Đã vượt giới hạn SMS. Vui lòng thử lại sau.",
        429,
      );
    if (endpoint === "VerificationCheck" && [400, 404].includes(r.status))
      return null;
    if (!r.ok) throw Error();
    return (await r.json()) as { sid: string; status: string; to: string };
  } catch (e) {
    if (e instanceof HttpException) throw e;
    throw new ServiceUnavailableException(
      "Không liên lạc được dịch vụ SMS. Vui lòng thử lại sau.",
    );
  }
}
export async function beginSignup(
  data: { name: string; email: string; password: string },
  input: unknown,
) {
  const mobile = phone.safeParse(input);
  check(mobile.success, "Nhập số di động Việt Nam hợp lệ, ví dụ 09xxxxxxxx.");
  const number = mobile.data,
    email = data.email;
  check(
    !(await db.user.findFirst({
      where: { OR: [{ email }, { phone: number }] },
      select: { id: true },
    })),
    "Email hoặc số điện thoại đã được đăng ký.",
  );
  const existing = { OR: [{ email }, { phone: number }] };
  const password = await hash(data.password, 12);
  const pending = await db.$transaction(async (t) => {
    const recent = await t.signupChallenge.findFirst({
      where: { ...existing, createdAt: { gt: new Date(Date.now() - 60000) } },
    });
    if (recent)
      throw new HttpException(
        "Vui lòng đợi 60 giây trước khi gửi lại mã.",
        429,
      );
    await t.signupChallenge.deleteMany({ where: existing });
    return t.signupChallenge.create({
      data: {
        email,
        phone: number,
        name: data.name,
        password,
        expiresAt: new Date(Date.now() + minutes * 60000),
      },
    });
  });
  const id = pending.id;
  try {
    if (local) {
      const code = String(randomInt(100000, 1000000));
      await mkdir(".sms-dev", { recursive: true });
      await writeFile(
        pathFor(id),
        "NA&NA • Mã thử nghiệm cho số kết thúc " +
          number.slice(-3) +
          ": " +
          code +
          "\nHết hạn sau 5 phút. Không gửi SMS thật.\n",
        { mode: 0o600, flag: "wx" },
      );
      setTimeout(() => void discard(id), minutes * 60000).unref();
      await db.signupChallenge.update({
        where: { id },
        data: { codeHash: otpHash(id, code) },
      });
    } else {
      const r = await verifyApi("Verifications", {
        To: e164(number),
        Channel: "sms",
      });
      check(
        r?.status === "pending" && r.to === e164(number) && r.sid,
        "Chưa gửi được mã SMS.",
      );
      await db.signupChallenge.update({
        where: { id },
        data: { providerSid: r.sid },
      });
    }
    return {
      challengeId: id,
      masked: "******" + number.slice(-4),
      expiresAt: pending.expiresAt,
      resendAfter: 60,
      local,
    };
  } catch (e) {
    await db.signupChallenge.deleteMany({ where: { id } });
    if (local) await discard(id);
    throw e;
  }
}
export async function completeSignup(body: unknown) {
  const { challengeId: id, code } = z
    .object({
      challengeId: str,
      code: z
        .string()
        .trim()
        .regex(/^\d{4,10}$/),
    })
    .parse(body);
  const active = { id, expiresAt: { gt: new Date() }, attempts: { lt: 5 } };
  const attempt = await db.signupChallenge.updateMany({
    where: active,
    data: { attempts: { increment: 1 } },
  });
  check(
    attempt.count,
    "Mã đã hết hạn, đã dùng hoặc đã nhập sai quá 5 lần. Hãy yêu cầu mã mới.",
  );
  const c = await db.signupChallenge.findUniqueOrThrow({ where: { id } });
  if (local) check(c.codeHash === otpHash(id, code), "Mã xác nhận không đúng.");
  else {
    check(c.providerSid, "Vui lòng yêu cầu mã SMS mới.");
    const r = await verifyApi("VerificationCheck", {
      VerificationSid: c.providerSid,
      Code: code,
    });
    check(
      r?.status === "approved" &&
        r.sid === c.providerSid &&
        r.to === e164(c.phone),
      "Mã SMS không đúng hoặc đã hết hạn.",
    );
  }
  const user = await db.$transaction(async (t) => {
    const used = await t.signupChallenge.deleteMany({
      where: { id, expiresAt: { gt: new Date() } },
    });
    check(used.count, "Mã đã được sử dụng hoặc hết hạn.");
    return t.user.create({
      data: {
        phone: c.phone,
        phoneVerifiedAt: local ? null : new Date(),
        email: c.email,
        password: c.password,
        name: c.name,
        userRoleList: { create: { role: { connect: { name: "Customer" } } } },
      },
      select: { id: true },
    });
  });
  if (local) await discard(id);
  return user.id;
}
