const fs = require("node:fs"),
  crypto = require("node:crypto");
const key = () => crypto.randomBytes(32).toString("hex");
const password = key();
const env = fs
  .readFileSync(".env.example", "utf8")
  .replaceAll("replace_me", password)
  .replace("JWT_SECRET=", "JWT_SECRET=" + key())
  .replace("SEED_PASSWORD=", "SEED_PASSWORD=" + key().slice(0, 18));
fs.writeFileSync(".env", env, { flag: "wx" });
