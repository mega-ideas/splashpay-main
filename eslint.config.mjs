import next from "eslint-config-next";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...next,
  ...nextTs,
  {
    ignores: ["node_modules/**", ".next/**", ".next-e2e/**", "target/**", "programs/**", "playwright-report/**", "test-results/**", "drizzle/**", "next-env.d.ts", "design/**/*.cjs"],
  },
  {
    rules: {
      // Money is integers. Catch accidental float parsing of amounts.
      "no-restricted-globals": ["error", { name: "parseFloat", message: "Money is integers: use lib/money parse helpers." }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
];

export default config;
