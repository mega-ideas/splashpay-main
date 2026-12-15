import { defineConfig } from "@playwright/test";
import { E2E_SHOP_WALLET } from "./tests/e2e/fixtures/addresses";
import { e2eAdmin } from "./tests/e2e/fixtures/admin";

// End-to-end tests at 390×844 (spec: mobile first), once in each theme.
//
// The server is built and started with a fixed, hermetic environment: devnet,
// no Privy (so the watch-only test wallet can stand in), a throwaway embedded
// database, and a public address as the demo shop's settlement wallet. No
// keys are involved anywhere. Prices, balances and quotes that would come
// from CoinGecko or Solana are faked in the browser per test (fixtures/api.ts).
//
// Locally the tests drive your installed Chrome (E2E_CHANNEL=msedge for Edge);
// CI installs Playwright's own Chromium.

const port = Number(process.env.E2E_PORT ?? 3100);
const channel = process.env.CI ? undefined : (process.env.E2E_CHANNEL ?? "chrome");

const phone = {
  browserName: "chromium" as const,
  channel,
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  locale: "en-MY",
  timezoneId: "Asia/Kuala_Lumpur",
};

const serverEnv: Record<string, string> = {
  NEXT_PUBLIC_SOLANA_CLUSTER: "devnet",
  NEXT_PUBLIC_JUDGE_MODE: "true",
  // What ships. .env.example has this false and nothing turns it on, so a
  // suite running with it true was checking an approve sheet nobody is
  // served: it read "Paid by Splashz" while every real customer reads
  // "Under RM 0.01, from your SOL". networkFeeLabel's unit test still pins
  // both wordings, so the sponsored one keeps its cover.
  NEXT_PUBLIC_FEES_SPONSORED: "false",
  // Cash accounts are a concept behind a flag; the tests turn it on so the
  // tab exists to be checked, rather than depending on a developer's .env.
  NEXT_PUBLIC_FIAT_ENABLED: "true",
  FIAT_ENABLED: "true",
  NEXT_PUBLIC_APP_URL: `http://localhost:${port}`,
  // Empty on purpose: process env wins over .env.local, so a developer's
  // Privy app id can't leak into the test build.
  NEXT_PUBLIC_PRIVY_APP_ID: "",
  NEXT_PUBLIC_PRIVY_CLIENT_ID: "",
  NEXT_PUBLIC_HATA_SIGNUP_URL: "",
  DATABASE_URL: "",
  // Pinned empty so this suite does not read whatever the machine happens to
  // have. CI has no .env.local, so there the program id is unset and checkout
  // refuses with a 503 that names the variable; once a devnet deploy put one
  // in .env.local here, the same run opened the order instead and only the
  // local run disagreed with CI. Tests that need a working checkout should set
  // it themselves rather than inherit it.
  NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID: "",
  PGLITE_DIR: ".data/pglite-e2e",
  // Its own build folder, so a test run never replaces the demo's .next.
  NEXT_DIST_DIR: ".next-e2e",
  DEMO_SHOP_WALLET: E2E_SHOP_WALLET,
  // Empty so Zeke's Speak and Upload say "Not set up on this server" whatever
  // .env.local holds, and no test can reach OpenAI or Anthropic.
  OPENAI_API_KEY: "",
  ANTHROPIC_API_KEY: "",
  // Keyless CoinGecko whatever .env.local holds: tests fake prices in the
  // browser and must never spend the real API plan.
  COINGECKO_API_KEY: "",
  COINGECKO_API_PLAN: "demo",
  // SC Shariah rulings on, whatever .env.local holds.
  SHARIAH_SCREENING_ENABLED: "true",
  // Perpetuals off, whatever .env.local holds. The demo build turns them on,
  // and the suite asserts the flag-off shape - that /trade is the Trade home,
  // that Perpetual and /api/perps are 404s, that no coin offers a perps
  // button. Pinning it here keeps those tests about the code rather than
  // about whoever's machine is running them.
  PERPS_ENABLED: "false",
  NEXT_PUBLIC_PERPS_ENABLED: "false",
  // Save & Win off, whatever .env.local holds, for the same reason: the demo
  // build turns it on and save-win.spec asserts the flag-off shape.
  SAVE_WIN_ENABLED: "false",
  NEXT_PUBLIC_SAVE_WIN_ENABLED: "false",
  // Split the table on (D53, 15 Dec 2026), which is how it ships: the suite
  // has to walk the thing customers get, and splitting is a real flow now
  // rather than a "Coming soon" card.
  SPLIT_ENABLED: "true",
  NEXT_PUBLIC_SPLIT_ENABLED: "true",
  // Empty so the webhook answers "not set up" whatever .env.local holds.
  HELIUS_WEBHOOK_SECRET: "",
  // A throwaway admin made for this run (fixtures/admin.ts): public address
  // here, secret only in memory. ADMIN_HOST empty = the default host.
  ADMIN_WALLETS: e2eAdmin().address,
  ADMIN_HOST: "",
};

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.spec.ts",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  // The test server runs one in-process database (PGlite). More than 4
  // browsers at once queue on it and time out on a desktop; E2E_WORKERS
  // overrides.
  workers: Number(process.env.E2E_WORKERS ?? 4),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "light", use: { ...phone, colorScheme: "light" } },
    { name: "dark", use: { ...phone, colorScheme: "dark" } },
  ],
  webServer: {
    // A production build, like the deploy. Set E2E_SKIP_BUILD=1 to reuse the last one.
    // The test database is wiped first, so every run starts from the seeded demo shop.
    command: `node scripts/e2e-reset-db.mjs && ${process.env.E2E_SKIP_BUILD ? "" : "pnpm next build && "}pnpm next start -p ${port}`,
    port,
    env: serverEnv,
    reuseExistingServer: !process.env.CI,
    // Builds on a slow disk can pass 5 minutes: E2E_SERVER_TIMEOUT (ms) raises it.
    timeout: Number(process.env.E2E_SERVER_TIMEOUT ?? 300_000),
  },
});
