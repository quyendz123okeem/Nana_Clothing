import "dotenv/config";
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== "127.0.0.1") throw Error("Local only");
const db = new EmbeddedPostgres({
  databaseDir: ".pgdata",
  port: Number(url.port),
  user: url.username,
  password: url.password,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  authMethod: "scram-sha-256",
});
if (!existsSync(".pgdata/PG_VERSION")) await db.initialise();
await db.start();
process.on("SIGINT", async () => {
  await db.stop();
  process.exit();
});
