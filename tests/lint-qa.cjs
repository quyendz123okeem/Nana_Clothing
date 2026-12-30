const path = require("node:path");
const root = path.resolve("test-results/lint/node_modules");
const { ESLint } = require(path.join(root, "eslint"));
const parser = require(
  path.join(root, "@typescript-eslint/parser/dist/index.js"),
);
(async () => {
  const lint = new ESLint({
    overrideConfigFile: true,
    overrideConfig: [
      {
        files: ["**/*.{ts,tsx,cjs}"],
        languageOptions: {
          parser,
          parserOptions: { ecmaFeatures: { jsx: true } },
        },
        rules: Object.fromEntries(
          [
            "no-unreachable",
            "no-dupe-keys",
            "no-dupe-else-if",
            "no-dupe-args",
            "no-duplicate-case",
            "no-invalid-regexp",
            "no-cond-assign",
            "no-constant-binary-expression",
            "no-self-assign",
            "no-unsafe-finally",
            "no-async-promise-executor",
            "no-fallthrough",
            "no-sparse-arrays",
            "use-isnan",
            "valid-typeof",
          ].map((r) => [r, "error"]),
        ),
      },
    ],
  });
  const results = await lint.lintFiles([
    "web/app/**/*.{ts,tsx}",
    "tests/*.{ts,cjs}",
    "api/**/*.ts",
    "prisma/**/*.ts",
  ]);
  console.log((await lint.loadFormatter("stylish")).format(results));
  console.log(results.length, "files");
  if (results.some((r) => r.errorCount)) process.exitCode = 1;
})();
