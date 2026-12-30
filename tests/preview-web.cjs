process.env.API_ORIGIN = "http://127.0.0.1:4200";
process.env.PUBLIC_URL = "http://localhost:3200";
process.argv = [
  process.execPath,
  require.resolve("next/dist/bin/next"),
  "dev",
  "web",
  "--webpack",
  "-H",
  "127.0.0.1",
  "-p",
  "3200",
];
require("next/dist/bin/next");
