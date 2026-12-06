import { test, expect, signIn, signInWithCachedProof, fakeApi, json, defaults, NOW } from "./fixtures/api";
import { E2E_WALLET } from "./fixtures/addresses";
import { amount, sheet } from "./fixtures/ui";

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
  await expect(page.getByRole("link", { name: /Shariah funds/ })).toHaveAttribute("href", "/grow/funds");
  await expect(page.getByRole("link", { name: /Jupiter Lend USDC/ })).toHaveAttribute("href", "/grow/jupiter-lend-usdc");
  // The count is the real list (6, the same as Your Earn and Explore); the
  // range spans the reported 30-day averages, Jupiter Lend USDC's from /api/earn.
  await expect(page.getByText("6 Solana vaults · 3.46% to 6.60% a year")).toBeVisible();
  await page.getByRole("link", { name: "Explore vaults" }).click();
  await expect(page).toHaveURL(/\/grow\/explore$/);
  await expect(page.getByRole("heading", { name: "Explore vaults" })).toBeVisible();
});

test("explore: vaults by risk, real rates only, higher risk hidden until asked", async ({ page }) => {
  await page.goto("/grow/explore");
  const recommended = page.getByRole("region", { name: "Available in Splashz now" });
  // Jupiter Lend USDC uses the same 30-day average as the Grow tab (/api/earn),
  // with today's rate small under it.
  await expect(recommended.getByText("4.47%")).toBeVisible();
  await expect(recommended.getByText("Today 3.25%")).toBeVisible();
  await expect(page.getByText("Recommended to start")).toHaveCount(0);
  // How old DeFiLlama's numbers are, from the asOf the API returns.
  await expect(page.getByText(/DeFiLlama, updated (just now|\d+ min ago)/)).toBeVisible();

  const lower = page.getByRole("region", { name: "Lower risk" });
  await expect(lower.getByText("Jupiter Lend USDT")).toBeVisible();
  await expect(lower.getByText("4.30%")).toBeVisible();
  await expect(lower.getByText("Today 4.25%")).toBeVisible();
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

  await expect(page.getByText(/Interest-based, not Shariah-compliant in our assessment\./)).toBeVisible();
  await expect(page.getByText(/Yields from DeFiLlama/)).toBeVisible();
});

test("explore: How we rate risk explains each tier and what it's based on", async ({ page }) => {
  await page.goto("/grow/explore");
  await page.getByRole("button", { name: "How we rate risk" }).click();
  const s = sheet(page, "How we rate risk");
  await expect(s).toBeVisible();
  for (const tier of ["Lower risk", "Medium risk", "Higher risk"]) await expect(s.getByText(tier, { exact: true })).toBeVisible();
  await expect(s.getByText(/Private credit/)).toBeVisible();
  await expect(s.getByText(/where the yield comes from, how easily you can take your money out/)).toBeVisible();
  await expect(s.getByText("Every tier can lose money, lower risk included.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(s).toBeHidden();
  await expect(page.getByRole("button", { name: "How we rate risk" })).toBeFocused();
});

test("explore: when DeFiLlama is down, other rates say unavailable instead of a number", async ({ page }) => {
  await fakeApi(page, { "/api/yields": YIELDS_DOWN });
  await page.goto("/grow/explore");
  await expect(page.getByRole("main").getByRole("status")).toContainText("DeFiLlama isn't answering");
  await expect(page.getByRole("region", { name: "Lower risk" }).getByText("unavailable")).toHaveCount(2);
  // The Jupiter Lend row still has its own source.
  await expect(page.getByRole("region", { name: "Available in Splashz now" }).getByText("4.47%")).toBeVisible();
  await expect(page.getByText(/DeFiLlama, updated/)).toHaveCount(0);
});

test("vault detail: Jupiter Lend USDC rate, average, risks; deposits off on devnet", async ({ page }) => {
  await signIn(page);
  await page.goto("/grow/explore");
  await page.getByRole("region", { name: "Available in Splashz now" }).getByRole("link").click();
  await expect(page).toHaveURL(/\/grow\/jupiter-lend-usdc$/);
  await expect(page.getByRole("heading", { name: "Jupiter Lend USDC" })).toBeVisible();
  await expect(amount(page, "4.47%")).toBeVisible();
  await expect(page.getByText("30-day average", { exact: true })).toBeVisible();
  await expect(page.getByText("Today 3.25% · variable")).toBeVisible();
  await expect(page.getByText("Mainnet only · live rates")).toBeVisible();
  await expect(page.getByText("Earn works on mainnet only", { exact: true })).toBeVisible();
  await expect(page.getByText("In your own wallet · you sign every move · withdraw any time")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add funds" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Withdraw" })).toBeDisabled();
  await expect(page.getByText("Smart-contract risk: you can lose money")).toBeVisible();
  await expect(page.getByText(/^Interest-based, not Shariah-compliant in our assessment\..*Splashz never holds your money\./)).toBeVisible();
});

test("vault detail: other vaults are information only, deposits coming soon", async ({ page }) => {
  await page.goto("/grow/kamino-rwa-usdc");
  await expect(page.getByRole("heading", { name: "Kamino RWA USDC" })).toBeVisible();
  await expect(page.getByText("Higher risk")).toBeVisible();
  await expect(page.getByText("6.60%")).toBeVisible();
  await expect(page.getByText("Today 6.12% · variable")).toBeVisible();
  await expect(page.getByText("US$ 30.7M")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add funds · coming soon" })).toBeDisabled();
  await expect(page.getByText(/Interest-based, not Shariah-compliant in our assessment\./)).toBeVisible();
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
  await expect(page.getByText("4.47% a year · 30-day avg · today 3.25%")).toBeVisible();
  await expect(page.getByText("Mainnet only · live rates")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add", exact: true })).toBeDisabled();
  await expect(page.getByText("Earn works on mainnet only", { exact: true })).toBeVisible();
  await expect(page.getByText("Pay from Earn", { exact: true })).toBeVisible();
  // Same "Pay from Earn" line as the Grow tab.
  await expect(page.getByText("Tops up a payment when your wallet runs short")).toBeVisible();
  await expect(page.getByText(/NEXT_PUBLIC_PRIVY_APP_ID/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Explore more vaults/ })).toHaveAttribute("href", "/grow/explore");
  await expect(page.getByText(/^Interest-based, not Shariah-compliant in our assessment\./)).toBeVisible();
});

test("your Earn: the real position, and withdraw goes to the approve sheet; the test wallet can't sign", async ({ page }) => {
  await signInWithCachedProof(page);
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
  // RM first: 200 USDC at RM 4.19, with the USDC small beside it.
  await expect(amount(page, "RM 838.00")).toBeVisible();
  await expect(page.getByText("200.00 USDC", { exact: true })).toBeVisible();
  // RM 838.00 × 3.25% ÷ 365 = 7.46 sen, integer sen rounded down.
  await expect(page.getByText("Earning about +RM 0.07 a day at today's rate")).toBeVisible();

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
  await expect(page.getByText(/Earn on Jupiter Lend is not one of these funds\. Interest-based, not Shariah-compliant in our assessment\./)).toBeVisible();
  await expect(page.getByText(/MYRC/)).toHaveCount(0);
  await expect(page.getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("textbox")).toHaveCount(0);
});

test("More: every section, live links only, stubs labelled", async ({ page }) => {
  await page.goto("/more");
  await expect(page.getByRole("heading", { name: "More" })).toBeVisible();
  for (const [name, href] of [
    ["Deposit", "/add"],
    ["Recipients", "/recipients"],
    ["Assets", "/assets"],
    ["Cash out", "/cash-out"],
    ["Shops", "/shops"],
    ["Business", "/business"],
    ["Me", "/me"],
    ["Security", "/me/security"],
    ["Appearance", "/me/appearance"],
    ["Verify once, coming soon", "/me/verify"],
    ["Splashz Card, coming soon", "/card"],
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
