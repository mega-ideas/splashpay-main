import type { Route } from "@playwright/test";
import { test, expect, fakeApi, json, signIn, NOW } from "./fixtures/api";

// The card a person reads before spending money on a token. What these hold
// it to: the verdict is visible without tapping anything, the lines that
// decided it are on the card, the full list and the disclaimer are one tap
// away, and the word "safe" never appears.

const lines = (over: Array<{ id: string; ok: boolean | null; text: string; weight: number }>) => over;

const JUP_MINT = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

// The coin page reads CoinGecko through /api/market, which the test server
// cannot reach. Without this the whole page stays a skeleton and the card
// never mounts, so the fixture is what makes these tests about the card.
const coin = {
  id: "jupiter-exchange-solana",
  symbol: "JUP",
  name: "Jupiter",
  image: null,
  rank: 42,
  vs: "myr",
  price: 4.01,
  change24h: 5.4,
  marketCap: 12.3e9,
  volume24h: 1.2e9,
  fdv: 40e9,
  watchOnly: false,
  stock: false,
  // The mint the card runs its checks against.
  jupiter: { mint: JUP_MINT, url: `https://jup.ag/swap?sell=${JUP_MINT}` },
  perps: false,
  profile: null,
  shariah: { enabled: false, ruling: null },
  asOf: NOW(),
  stale: false,
  source: "CoinGecko",
};

const market = (check: Record<string, unknown>) => ({
  "/api/market/*": async (route: Route) =>
    route.request().url().includes("/candles")
      ? json(route, { id: coin.id, vs: "myr", range: "7D", candles: [], asOf: NOW(), stale: false })
      : json(route, coin),
  "/api/token-check": check,
});

const amber = {
  mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  name: "Jupiter",
  symbol: "JUP",
  verdict: "careful",
  asOf: "2026-12-15T02:47:00.000Z",
  stale: false,
  lines: lines([
    { id: "holders", ok: false, text: "Top 10 wallets hold 65%: a few people can move the price", weight: 69 },
    { id: "trap", ok: null, text: "We can't tell whether you'd be able to sell it", weight: 60 },
    { id: "liquidity", ok: true, text: "Easy to sell: RM 12,505,791.49 can trade", weight: 20 },
    { id: "freeze", ok: true, text: "Nobody can freeze this token in your wallet", weight: 12 },
  ]),
};

const red = {
  ...amber,
  verdict: "cant-use",
  lines: lines([{ id: "trap", ok: false, text: "Looks like a token you can buy but not sell", weight: 100 }]),
};

test("the verdict and its reasons are readable without tapping anything", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, market(amber));
  await page.goto("/market/jupiter-exchange-solana");

  const card = page.getByRole("region", { name: /Checks: Careful/ });
  await expect(card).toBeVisible();
  await expect(card.getByText("Top 10 wallets hold 65%: a few people can move the price")).toBeVisible();
});

test("the full checks and the disclaimer are one tap away", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, market(amber));
  await page.goto("/market/jupiter-exchange-solana");

  await page.getByRole("button", { name: "See all checks" }).click();
  const sheet = page.getByRole("dialog", { name: "Checks" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText("Nobody can freeze this token in your wallet")).toBeVisible();
  await expect(sheet.getByText(/Checks can't catch every scam/)).toBeVisible();
  await expect(sheet.getByText(/Data by CoinGecko/)).toBeVisible();
});

test("a token you cannot sell says so first and plainly", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, market(red));
  await page.goto("/market/jupiter-exchange-solana");

  const card = page.getByRole("region", { name: /Checks: Can't use/ });
  await expect(card).toBeVisible();
  await expect(card.getByText("Looks like a token you can buy but not sell")).toBeVisible();
});

test("it never tells anyone a token is safe", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, market(amber));
  await page.goto("/market/jupiter-exchange-solana");
  await page.getByRole("button", { name: "See all checks" }).click();
  await expect(page.getByRole("dialog", { name: "Checks" })).toBeVisible();

  const text = (await page.locator("body").innerText()).toLowerCase();
  expect(text).not.toContain("is safe");
  expect(text).not.toContain("safe to buy");
});

test("when the checks can't be run, it says so instead of staying silent", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, market({ error: "Prices from CoinGecko are unavailable right now." }));
  await page.goto("/market/jupiter-exchange-solana");

  await expect(page.getByText(/We couldn't run the checks just now/)).toBeVisible();
});
