import { test, expect, signIn, fakeApi, json, defaults, NOW } from "./fixtures/api";
import { E2E_WALLET } from "./fixtures/addresses";
import { sheet } from "./fixtures/ui";

// Grow sub-pages (Explore vaults, vault detail, Your Earn, Shariah funds) and
// the More menu. DeFiLlama is faked through /api/yields; Jupiter Lend through
// /api/earn (fixtures default: devnet, deposits off).

type Risk = "lower" | "medium" | "higher";
const row = (slug: string, name: string, asset: string, risk: Risk, apyBps: number | null, apy30dBps: number | null, tvlUsd: number | null, actionable = false) => ({
  slug,
  name,
  protocol: name.split(" ")[0],
  asset,
  risk,
  blurb: "",
  source: "",
  kind: "Lending",
  withdraw: "Any time",
  pool: slug,
  actionable,
  apyBps,
  apy30dBps,
  tvlUsd,
  asOf: NOW(),
});

const YIELDS = {
  vaults: [
    row("jupiter-lend-usdc", "Jupiter Lend USDC", "USDC", "lower", 328, 446, 445_455_157, true),
    row("jupiter-lend-usdt", "Jupiter Lend USDT", "USDT", "lower", 425, 430, 14_139_840),
    row("kamino-steakhouse-usdc", "Kamino Steakhouse USDC", "USDC", "lower", 181, 357, 14_244_111),
    row("ondo-usdy", "Ondo USDY", "USDY", "medium", 377, 375, 7_723_843),
    row("kamino-maple-usdc", "Kamino Maple Market USDC", "USDC", "medium", 9, 346, 4_482_225),
    row("kamino-rwa-usdc", "Kamino RWA USDC", "USDC", "higher", 612, 660, 30_717_343),
  ],
  available: true,
  stale: false,
  source: "DeFiLlama",
  asOf: NOW(),
};

const YIELDS_DOWN = { ...YIELDS, available: false, vaults: YIELDS.vaults.map((v) => ({ ...v, apyBps: null, apy30dBps: null, tvlUsd: null, asOf: null })) };

test.beforeEach(async ({ page }) => {
  await fakeApi(page, { "/api/yields": YIELDS });
});

test("the Grow tab links to its sub-pages", async ({ page }) => {
  await page.goto("/grow");
  await expect(page.getByRole("link", { name: /Your Earn/ })).toHaveAttribute("href", "/grow/earn");
  await expect(page.getByRole("link", { name: /Shariah funds/ })).toHaveAttribute("href", "/grow/funds");
  await expect(page.getByRole("link", { name: /Jupiter Lend USDC/ })).toHaveAttribute("href", "/grow/jupiter-lend-usdc");
  await page.getByRole("link", { name: "See all" }).click();
  await expect(page).toHaveURL(/\/grow\/explore$/);
  await expect(page.getByRole("heading", { name: "Explore vaults" })).toBeVisible();
});

test("explore: vaults by risk, real rates only, higher risk hidden until asked", async ({ page }) => {
  await page.goto("/grow/explore");
  const recommended = page.getByRole("region", { name: "Recommended to start" });
  // Jupiter Lend USDC uses the same 30-day average as the Grow tab (/api/earn).
  await expect(recommended.getByText("4.47%")).toBeVisible();
  await expect(recommended.getByText("30-day avg")).toBeVisible();

  const lower = page.getByRole("region", { name: "Lower risk" });
  await expect(lower.getByText("Jupiter Lend USDT")).toBeVisible();
  await expect(lower.getByText("4.30%")).toBeVisible();
  await expect(lower.getByText("Deposits coming soon")).toHaveCount(2);
  await expect(page.getByRole("region", { name: "Medium risk" }).getByText("Ondo USDY")).toBeVisible();

  await expect(page.getByText("Kamino RWA USDC")).toHaveCount(0);
  await page.getByRole("switch", { name: "Show higher-risk vaults" }).click();
  await expect(page.getByRole("switch", { name: "Show higher-risk vaults" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("region", { name: "Higher risk" }).getByText("Kamino RWA USDC")).toBeVisible();

  await page.getByRole("radio", { name: "USDT" }).click();
  await expect(page.getByText("Jupiter Lend USDT")).toBeVisible();
  await expect(page.getByText("Ondo USDY")).toHaveCount(0);
  await expect(recommended).toHaveCount(0);

  await expect(page.getByText(/Interest-based, not Shariah\./)).toBeVisible();
  await expect(page.getByText(/Yields from DeFiLlama/)).toBeVisible();
});

test("explore: when DeFiLlama is down, other rates say unavailable instead of a number", async ({ page }) => {
  await fakeApi(page, { "/api/yields": YIELDS_DOWN });
  await page.goto("/grow/explore");
  await expect(page.getByRole("main").getByRole("status")).toContainText("DeFiLlama isn't answering");
  await expect(page.getByRole("region", { name: "Lower risk" }).getByText("unavailable")).toHaveCount(2);
  // The Jupiter Lend row still has its own source.
  await expect(page.getByRole("region", { name: "Recommended to start" }).getByText("4.47%")).toBeVisible();
});

test("vault detail: Jupiter Lend USDC rate, average, risks; deposits off on devnet", async ({ page }) => {
  await signIn(page);
  await page.goto("/grow/explore");
  await page.getByRole("region", { name: "Recommended to start" }).getByRole("link").click();
  await expect(page).toHaveURL(/\/grow\/jupiter-lend-usdc$/);
  await expect(page.getByRole("heading", { name: "Jupiter Lend USDC" })).toBeVisible();
  await expect(page.getByText("4.47%")).toBeVisible();
  await expect(page.getByText("30-day average", { exact: true })).toBeVisible();
  await expect(page.getByText("3.25% a year now · variable")).toBeVisible();
  await expect(page.getByText(/Mainnet only\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Add funds" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Withdraw" })).toBeDisabled();
  await expect(page.getByText("Smart-contract risk: you can lose money")).toBeVisible();
  await expect(page.getByText(/^Interest-based, not Shariah\..*Splash never holds your money\./)).toBeVisible();
});

test("vault detail: other vaults are information only, deposits coming soon", async ({ page }) => {
  await page.goto("/grow/kamino-rwa-usdc");
  await expect(page.getByRole("heading", { name: "Kamino RWA USDC" })).toBeVisible();
  await expect(page.getByText("Higher risk")).toBeVisible();
  await expect(page.getByText("6.60%")).toBeVisible();
  await expect(page.getByText("US$ 30.7M")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add funds · coming soon" })).toBeDisabled();
  await expect(page.getByText(/Interest-based, not Shariah\./)).toBeVisible();
});

test("an unknown vault is a 404", async ({ page }) => {
  const res = await page.goto("/grow/not-a-vault");
  expect(res?.status()).toBe(404);
});

test("your Earn: honest empty state when there's no position", async ({ page }) => {
  await signIn(page);
  await page.goto("/grow/earn");
  await expect(page.getByRole("heading", { name: "Your Earn" })).toBeVisible();
  await expect(page.getByText("Nothing in Earn yet")).toBeVisible();
  await expect(page.getByText("3.25% a year · variable")).toBeVisible();
  await expect(page.getByText(/Mainnet only\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Add", exact: true })).toBeDisabled();
  await expect(page.getByText("Pay from Earn")).toBeVisible();
  await expect(page.getByRole("link", { name: /Explore more vaults/ })).toHaveAttribute("href", "/grow/explore");
  await expect(page.getByText(/^Interest-based, not Shariah\./)).toBeVisible();
});

test("your Earn: the real position, and withdraw goes to the approve sheet; the test wallet can't sign", async ({ page }) => {
  await signIn(page);
  let body: Record<string, unknown> | null = null;
  await fakeApi(page, {
    "/api/earn": {
      ...defaults["/api/earn"],
      available: true,
      reason: null,
      position: { sharesBase: "195000000", underlyingBase: "200000000" },
      earnedBase: "1234",
    },
    "/api/earn/build": async (route) => {
      body = route.request().postDataJSON();
      await json(route, { wire: "AAAA", kind: "withdraw", amountBase: "200000000", simulation: { ok: true, error: null } });
    },
  });
  await page.goto("/grow/earn");
  await expect(page.getByText("Live", { exact: true })).toBeVisible();
  await expect(page.getByText("200.00", { exact: false }).first()).toBeVisible();
  // 200 USDC at RM 4.19.
  await expect(page.getByText("About RM 838.00")).toBeVisible();
  // 200 USDC × 3.25% ÷ 365, integer base units.
  await expect(page.getByText("Earning about +0.0178 USDC a day at today's rate")).toBeVisible();

  await page.getByRole("button", { name: "Withdraw" }).click();
  const entry = sheet(page, "Withdraw from Earn");
  await entry.getByRole("button", { name: "Max" }).click();
  await entry.getByRole("button", { name: "Review" }).click();

  const approve = page.getByRole("dialog", { name: "Withdraw", exact: true });
  await expect(approve.getByText("200.00 USDC back to your wallet")).toBeVisible();
  expect(body).toEqual({ kind: "withdraw", owner: E2E_WALLET, amountBase: "max" });
  await approve.getByRole("button", { name: "Withdraw" }).click();
  await expect(approve.getByRole("alert")).toContainText("watch-only test wallet");
});

test("Shariah funds: coming soon, licensed fund manager, nothing to buy", async ({ page }) => {
  await page.goto("/grow/funds");
  await expect(page.getByRole("heading", { name: "Shariah funds" }).first()).toBeVisible();
  await expect(page.getByText("Licensed fund manager", { exact: true })).toHaveCount(3);
  await expect(page.getByText("Coming soon").first()).toBeVisible();
  await expect(page.getByText(/Earn on Jupiter Lend is not one of these funds\. Interest-based, not Shariah\./)).toBeVisible();
  await expect(page.getByText(/MYRC/)).toHaveCount(0);
  await expect(page.getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("textbox")).toHaveCount(0);
});

test("More: every section, live links only, stubs labelled", async ({ page }) => {
  await page.goto("/more");
  await expect(page.getByRole("heading", { name: "More" })).toBeVisible();
  for (const [name, href] of [
    ["Add money", "/add"],
    ["Recipients", "/recipients"],
    ["Assets", "/assets"],
    ["Cash out", "/cash-out"],
    ["Shops", "/shops"],
    ["Business", "/business"],
    ["Me", "/me"],
    ["Security", "/me/security"],
    ["Appearance", "/me/appearance"],
    ["Verify once, coming soon", "/me/verify"],
    ["Splash Card, coming soon", "/card"],
    ["Zeke's allowance, coming soon", "/zeke/allowance"],
    ["Funds, coming soon", "/grow/funds"],
    ["Explore", "/grow/explore"],
  ] as const) {
    await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
  }
  // Not built at all: labelled, and not links.
  for (const name of ["Swap", "Bills", "Split bill"]) {
    await expect(page.getByRole("group", { name: `${name}, coming soon` })).toBeVisible();
    await expect(page.getByRole("link", { name: new RegExp(`^${name}`) })).toHaveCount(0);
  }
  await page.getByRole("link", { name: "Explore", exact: true }).click();
  await expect(page).toHaveURL(/\/grow\/explore$/);
});
