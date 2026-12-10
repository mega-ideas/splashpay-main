import { test, expect, signIn, signInWithCachedProof, fakeApi, defaults, json } from "./fixtures/api";
import { E2E_WALLET } from "./fixtures/addresses";
import { amount, sheet } from "./fixtures/ui";

// Stake SOL as JupSOL (spec 5.5a, D50). The test build is devnet, where
// staking is off, so the live cases fake /api/stake as mainnet would answer
// and fake the build. Nothing reaches Jupiter or Solana (the fixture aborts
// them), and the watch-only wallet can't sign: no money moves.

// The JupSOL pool as read on mainnet on 9 Dec 2026: 1 JupSOL ≈ 1.2237 SOL.
const POOL = { totalLamports: "4739816638213305", poolTokenSupply: "3873342583482469", epoch: "1109", currentEpoch: "1109", stale: false };
const live = (wallet: { lamports: string; jupsolBase: string }) => ({ ...defaults["/api/stake"], available: true, reason: null, pool: POOL, wallet });

const built = (over: Record<string, unknown> = {}) => ({
  wire: "AQID",
  simulation: { ok: true, error: null },
  kind: "stake",
  inBase: "950000000",
  outBase: "776000000",
  minOutBase: "772120000",
  route: "Example AMM",
  slippageBps: 50,
  poolGapBps: 15,
  quotedAt: new Date().toISOString(),
  ...over,
});

test("Grow: Stake SOL is a live entry with its variable rate, not Coming soon", async ({ page }) => {
  await page.goto("/grow");
  const card = page.getByRole("link", { name: /Stake SOL/ });
  await expect(card).toHaveAttribute("href", "/grow/stake");
  await expect(card.getByText("Earn on SOL as JupSOL · 5.14% a year, variable")).toBeVisible();
  await expect(card.getByText("Coming soon")).toHaveCount(0);
});

test("on devnet: rate with source and date, both labels, buttons off", async ({ page }) => {
  await signIn(page);
  await page.goto("/grow/stake");
  await expect(page.getByRole("heading", { name: "Stake SOL", exact: true })).toBeVisible();
  await expect(page.getByText("Stake SOL as JupSOL")).toBeVisible();
  await expect(page.getByText("5.14% a year · 30-day avg · variable")).toBeVisible();
  await expect(page.getByText(/^Staking rate from DeFiLlama, \d{1,2} \w{3} \d{4}$/)).toBeVisible();
  await expect(page.getByText("No SC Shariah ruling yet").first()).toBeVisible();
  await expect(page.getByText("SOL price can fall").first()).toBeVisible();
  await expect(page.getByText("Stake SOL works on mainnet only")).toBeVisible();
  await expect(page.getByRole("button", { name: "Stake SOL", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Unstake", exact: true })).toBeDisabled();
  await expect(page.getByText("Stake pool rate unavailable right now")).toBeVisible();
  await expect(page.getByText("Price data by CoinGecko")).toBeVisible();
  await expect(page.getByText(/Splashz never holds your money\./).first()).toBeVisible();
});

test("when DeFiLlama is down, it says so instead of a number", async ({ page }) => {
  await fakeApi(page, { "/api/stake": { ...defaults["/api/stake"], apy: { avg30dBps: null, latestBps: null, asOf: null } } });
  await page.goto("/grow/stake");
  await expect(page.getByText("Rate unavailable", { exact: true })).toBeVisible();
  await expect(page.getByText("DeFiLlama isn't answering right now.")).toBeVisible();
  await expect(page.getByText(/5\.14%/)).toHaveCount(0);
});

test("with JupSOL: amount, SOL at the pool rate and RM, and a row under Your vaults", async ({ page }) => {
  await signIn(page);
  let asked = "";
  await fakeApi(page, {
    "/api/stake": async (route) => {
      asked = new URL(route.request().url()).search;
      await json(route, live({ lamports: "1000000000", jupsolBase: "400000000" }));
    },
  });
  await page.goto("/grow/stake");
  // 0.4 JupSOL × 1.2237 SOL = 0.48948 SOL; × RM 650.12 = RM 318.22.
  await expect(amount(page, "RM 318.22")).toBeVisible();
  await expect(page.getByText("0.4000 JupSOL · ≈ 0.4894 SOL at the pool rate")).toBeVisible();
  await expect(page.getByText("Stake pool rate today: 1 JupSOL = 1.2237 SOL")).toBeVisible();
  await expect(page.getByText(/Pool rate: the JupSOL stake pool account on Solana, epoch 1109\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Unstake", exact: true })).toBeEnabled();
  expect(asked).toContain(`owner=${E2E_WALLET}`);

  await page.goto("/grow");
  const row = page.getByRole("region", { name: "Your vaults" }).getByRole("link", { name: /Staked SOL/ });
  await expect(row).toHaveAttribute("href", "/grow/stake");
  await expect(row.getByText("0.4000 JupSOL · ≈ 0.4894 SOL")).toBeVisible();
  await expect(row.getByText("RM 318.22")).toBeVisible();
});

test("stake: Max keeps 0.05 SOL back; the sheet shows minimum received and the test run; you sign it", async ({ page }) => {
  await signInWithCachedProof(page);
  const bodies: Array<Record<string, unknown>> = [];
  let proof: string | null = null;
  await fakeApi(page, {
    "/api/stake": live({ lamports: "1000000000", jupsolBase: "0" }),
    "/api/stake/build": async (route) => {
      bodies.push(route.request().postDataJSON() as Record<string, unknown>);
      proof = route.request().headers()["x-wallet-proof"] ?? null;
      await json(route, built());
    },
  });
  await page.goto("/grow/stake");
  await expect(page.getByText("You have 1.0000 SOL. Splashz keeps 0.05 SOL back for fees, so you can stake 0.9500 SOL.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Unstake", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Stake SOL", exact: true }).click();

  const entry = sheet(page, "Stake SOL");
  await expect(entry.getByText("You can stake 0.9500 SOL. Splashz keeps 0.05 SOL back for fees.")).toBeVisible();
  // More than you can stake: refused before asking anyone.
  await entry.getByRole("textbox", { name: "SOL amount" }).fill("0.96");
  await expect(entry.getByText("More than you can stake. Splashz keeps 0.05 SOL back for fees.")).toBeVisible();
  await expect(entry.getByRole("button", { name: "Review" })).toBeDisabled();
  await entry.getByRole("button", { name: "Max" }).click();
  await expect(entry.getByRole("textbox", { name: "SOL amount" })).toHaveValue("0.950000000");
  await expect(entry.getByText("About RM 617.61 at today's SOL price")).toBeVisible();
  await expect(entry.getByText("No SC Shariah ruling yet")).toBeVisible();
  await expect(entry.getByText("SOL price can fall", { exact: true })).toBeVisible();
  await entry.getByRole("button", { name: "Review" }).click();

  const approve = sheet(page, "Confirm stake");
  await expect(approve.getByText("SOL to JupSOL")).toBeVisible();
  await expect(amount(approve, "RM 617.61")).toBeVisible();
  await expect(approve.getByText("0.9500 SOL for at least 0.7721 JupSOL")).toBeVisible();
  await expect(approve.getByText("Minimum received")).toBeVisible();
  await expect(approve.getByText("0.7721 JupSOL", { exact: true })).toBeVisible();
  await expect(approve.getByText("0.50% max")).toBeVisible();
  // The user's own SOL pays this fee, even on a sponsored build.
  await expect(approve.getByText("Under RM 0.01, from your SOL")).toBeVisible();
  await expect(approve.getByText("Test run: at least 0.7721 JupSOL lands in your own wallet")).toBeVisible();
  await expect(approve.getByText("No SC Shariah ruling yet")).toBeVisible();
  await expect(approve.getByText("SOL price can fall", { exact: true })).toBeVisible();
  await expect(approve.getByText(/less JupSOL than the stake pool rate/)).toHaveCount(0);

  expect(bodies).toEqual([{ kind: "stake", owner: E2E_WALLET, amountBase: "950000000" }]);
  expect(proof).toBeTruthy();

  // Only the user's wallet can approve; the watch-only one can't sign.
  await approve.getByRole("button", { name: "Stake SOL" }).click();
  await expect(approve.getByText("This is a watch-only test wallet. It can't sign, so no money moved.")).toBeVisible();
});

test("unstake more than 1% below the pool rate warns before you approve", async ({ page }) => {
  await signInWithCachedProof(page);
  await fakeApi(page, {
    "/api/stake": live({ lamports: "60000000", jupsolBase: "300000000" }),
    "/api/stake/build": built({ kind: "unstake", inBase: "300000000", outBase: "362000000", minOutBase: "360190000", poolGapBps: 140 }),
  });
  await page.goto("/grow/stake");
  await page.getByRole("button", { name: "Unstake", exact: true }).click();
  const entry = sheet(page, "Unstake JupSOL");
  await expect(entry.getByText("You have 0.3000 JupSOL.")).toBeVisible();
  await entry.getByRole("textbox", { name: "JupSOL amount" }).fill("0.3");
  // 0.3 JupSOL at the pool rate is 0.3671 SOL ≈ RM 238.66.
  await expect(entry.getByText("About RM 238.66 at today's SOL price")).toBeVisible();
  await entry.getByRole("button", { name: "Review" }).click();

  const approve = sheet(page, "Confirm unstake");
  await expect(approve.getByText("JupSOL to SOL")).toBeVisible();
  await expect(approve.getByText("0.3000 JupSOL for at least 0.3601 SOL")).toBeVisible();
  await expect(approve.getByRole("alert").filter({ hasText: "This swap gives 1.40% less SOL than the stake pool rate." })).toBeVisible();
  // A warning, not a block: the test run passed, so you can still approve.
  await expect(approve.getByRole("button", { name: "Unstake" })).toBeEnabled();
});

test("a failed test run shows the reason and no approve button", async ({ page }) => {
  await signInWithCachedProof(page);
  await fakeApi(page, {
    "/api/stake": live({ lamports: "1000000000", jupsolBase: "0" }),
    "/api/stake/build": built({ simulation: { ok: false, error: "The test run didn't deliver the JupSOL Jupiter quoted. Nothing was sent." } }),
  });
  await page.goto("/grow/stake");
  await page.getByRole("button", { name: "Stake SOL", exact: true }).click();
  const entry = sheet(page, "Stake SOL");
  await entry.getByRole("textbox", { name: "SOL amount" }).fill("0.5");
  await entry.getByRole("button", { name: "Review" }).click();
  const approve = sheet(page, "Confirm stake");
  await expect(approve.getByText(/The test run didn't deliver the JupSOL Jupiter quoted\./)).toBeVisible();
  await expect(approve.getByRole("button", { name: "Stake SOL" })).toHaveCount(0);
});

test("the quote is fetched again after 30 seconds", async ({ page }) => {
  await page.clock.install();
  await signInWithCachedProof(page);
  let calls = 0;
  await fakeApi(page, {
    "/api/stake": live({ lamports: "1000000000", jupsolBase: "0" }),
    "/api/stake/build": async (route) => {
      calls++;
      await json(route, built({ outBase: calls === 1 ? "776000000" : "780000000", minOutBase: calls === 1 ? "772120000" : "776100000" }));
    },
  });
  await page.goto("/grow/stake");
  await page.getByRole("button", { name: "Stake SOL", exact: true }).click();
  const entry = sheet(page, "Stake SOL");
  await entry.getByRole("textbox", { name: "SOL amount" }).fill("0.95");
  await entry.getByRole("button", { name: "Review" }).click();
  const approve = sheet(page, "Confirm stake");
  await expect(approve.getByText("0.9500 SOL for at least 0.7721 JupSOL")).toBeVisible();
  expect(calls).toBe(1);

  await page.clock.fastForward("00:31");
  await expect(approve.getByText("0.9500 SOL for at least 0.7761 JupSOL")).toBeVisible();
  expect(calls).toBe(2);
});
