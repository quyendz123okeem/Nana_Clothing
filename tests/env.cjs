require("dotenv/config");
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== "127.0.0.1" || process.env.NODE_ENV === "production")
  throw Error("Chỉ chạy trên máy phát triển");
url.pathname = "/nana_test";
process.env.DATABASE_URL = url.href;
for (const key of [
  "OPENAI_API_KEY",
  "SMTP_URL",
  "CLOUDINARY_URL",
  "GOOGLE_CLIENT_ID",
  "VNP_SECRET",
  "MOMO_SECRET",
  "PAYOS_CHECKSUM",
])
  process.env[key] = "";
process.env.SMS_MODE="local";
process.env.PORT = "4100";
process.env.HOST = "127.0.0.1";
process.env.TEST_API = "http://127.0.0.1:4100/api/";
