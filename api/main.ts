import "reflect-metadata";
import {
  Module,
  Catch,
  ExceptionFilter,
  ArgumentsHost,
  HttpException,
} from "@nestjs/common";
import { NestFactory, APP_GUARD } from "@nestjs/core";
import { ThrottlerModule, ThrottlerGuard } from "@nestjs/throttler";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { Operations, expirePayments } from "./operations";
import { describeApi } from "./openapi";
import { Auth } from "./auth";
import { Admin } from "./admin";
import { Catalog } from "./catalog";
import { Orders } from "./orders";
import { Payments } from "./payments";
import { db, env } from "./core";
@Catch()
class Errors implements ExceptionFilter {
  catch(e: unknown, host: ArgumentsHost) {
    const http = e instanceof HttpException,
      prisma = e instanceof Prisma.PrismaClientKnownRequestError;
    const status = http
      ? e.getStatus()
      : e instanceof ZodError
        ? 400
        : prisma
          ? e.code === "P2025"
            ? 404
            : 409
          : 500;
    if (status === 500) console.error(e instanceof Error ? e.name : "Unknown");
    host
      .switchToHttp()
      .getResponse()
      .status(status)
      .json({
        message: http
          ? e.message
          : e instanceof ZodError
            ? "Kiểm tra trường " + e.issues[0].path.join(".")
            : status === 404
              ? "Không tìm thấy bản ghi"
              : status === 409
                ? "Dữ liệu trùng, đã thay đổi hoặc đang được sử dụng"
                : "Lỗi máy chủ",
      });
  }
}
@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 150 }])],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
  controllers: [Operations, Auth, Admin, Catalog, Orders, Payments],
})
class App {}
async function run() {
  const app = await NestFactory.create<
    import("@nestjs/platform-express").NestExpressApplication
  >(App, { logger: ["error", "warn"] });
  app.useBodyParser?.("json", { limit: "6mb" });
  app.setGlobalPrefix("api");
  app.use(
    (
      req: import("express").Request,
      res: import("express").Response,
      next: import("express").NextFunction,
    ) => {
      const start = Date.now();
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      res.on("finish", () => {
        if (env.HTTP_LOG === "1" || res.statusCode >= 500)
          console.log(
            JSON.stringify({
              method: req.method,
              route: req.route?.path || "unknown",
              status: res.statusCode,
              durationMs: Date.now() - start,
            }),
          );
      });
      next();
    },
  );
  app.enableCors({ origin: env.PUBLIC_URL || "http://localhost:3000" });
  app.useGlobalFilters(new Errors());
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle("NA&NA")
      .setVersion("1")
      .addBearerAuth()
      .build(),
  );
  describeApi(document);
  SwaggerModule.setup("api/docs", app, document);
  await app.listen(Number(env.PORT || 4000), env.HOST || "127.0.0.1");
  const sweep = () =>
    expirePayments().catch(() =>
      console.error("Không thể kiểm tra hạn giữ kho"),
    );
  const clean = () =>
    db.signupChallenge
      .deleteMany({ where: { expiresAt: { lt: new Date() } } })
      .catch(() => console.error("Không thể dọn đăng ký hết hạn"));
  void clean();
  setInterval(clean, 60000).unref();
  void sweep();
  setInterval(sweep, 60000).unref();
  console.log("API ready");
}
run();
