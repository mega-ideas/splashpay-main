import { test, expect, signIn, fakeApi, json, MYR_PER_USDC, NOW } from "./fixtures/api";
import { DEVNET_USDC, E2E_SHOP_WALLET, E2E_WALLET } from "./fixtures/addresses";
import { amount, sheet } from "./fixtures/ui";
import type { Page } from "@playwright/test";

/**
 * Sign in as the watch-only wallet with a wallet proof already cached for the
 * session, as after a real first signature. The order routes are faked here,
 * so the proof's signature is never checked.
 */
async function signInForCheckout(page: Page) {
  await signIn(page);
  await page.addInitScript((wallet) => {
    const value = btoa(JSON.stringify({ wallet, issuedAt: new Date().toISOString(), signature: btoa("e2e") }));
    sessionStorage.setItem(`splashz-proof:v2:${wallet}`, value);
  }, E2E_WALLET);
}

// The hero flow on devnet: the demo shop's menu, a cart, the "Pay the café"
// review, then the approve sheet. The server's quotes need CoinGecko and a
// devnet simulation, so POST /api/orders/quote and POST /api/orders are
// faked with realistic answers; the menu itself is real, from the seeded
// test database.

const MENU = "/m/kopi-corner/t/7";
const usdc = { symbol: "USDC", mint: DEVNET_USDC, decimals: 6, tokenProgram: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", peg: "USD", name: "US dollar stablecoin (devnet)", badge: "var(--orb-blue)" };

const shopWallet = { ok: true, wallet: E2E_SHOP_WALLET, detail: "Shop wallet matches Splash Menus listing" };

function usdcQuote(totalSen: number) {
  // RM 12.50 / 4.19 = 2.983293 USDC.
  const base = String((BigInt(totalSen) * 10n ** 6n * 10n ** 8n) / BigInt(MYR_PER_USDC) / 100n);
  return {
    ok: true,
    totalSen,
    myrPerUsdc: MYR_PER_USDC,
    source: "CoinGecko",
    asOf: NOW(),
    stale: false,
    settle: { token: usdc, amountBase: base },
    pay: { token: usdc, estimateBase: base },
    payRateMicro: "4190000",
    swap: false,
    checks: [
      { ok: true, group: "price", label: "Price", detail: "Rate: 1 USDC = RM 4.19" },
      { ok: true, group: "price", label: "USDC peg", detail: "0.01% from US$1" },
      { ok: true, group: "liquidity", label: "Swap", detail: "No swap needed" },
    ],
  };
}

function review(totalSen: number, lines: Array<{ itemId: string; name: string; qty: number; unitSen: number }> = []) {
  return {
    shop: { slug: "kopi-corner", name: "Kopi Corner", isDemo: true, table: "7" },
    lines: lines.map((l) => ({ ...l, lineSen: l.unitSen * l.qty })),
    totalSen,
    options: [
      { symbol: "MYRC", available: false, reason: "Not on devnet", quote: null },
      { symbol: "USDC", available: true, reason: null, quote: usdcQuote(totalSen) },
    ],
    shopWallet,
  };
}

function checkout(totalSen: number, simulation: { ok: boolean; error: string | null } = { ok: true, error: null }) {
  const quote = usdcQuote(totalSen);
  return {
    orderId: "ord_e2e_1",
    orderSeq: 42,
    memo: "SPL-ord_e2e_1",
    shop: { slug: "kopi-corner", name: "Kopi Corner", isDemo: true, table: "7" },
    lines: [],
    quote,
    route: null,
    payAmountBase: quote.pay.estimateBase,
    shopWallet,
    transaction: { wire: "AAAA", simulation: { ...simulation, unitsConsumed: 41000, logs: [] }, lastValidBlockHeight: "1" },
    expiresAt: new Date(Date.now() + 120_000).toISOString(),
  };
}

test("the demo shop's menu is labelled and builds a cart", async ({ page }) => {
  await page.goto(MENU);
  await expect(page.getByRole("note").filter({ hasText: "Demo shop by Move Labs" })).toBeVisible();
  await expect(page.getByText("Table 7")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Kopi Corner" })).toBeVisible();
  await expect(page.getByText("SS2, Petaling Jaya · pay in devnet USDC")).toBeVisible();
  await expect(page.getByText("Black coffee, local roast · RM 3.50")).toBeVisible();
  // The seeded menu has sections, so it gets tabs.
  const tabs = page.getByRole("tablist", { name: "Menu sections" });
  for (const name of ["All", "Drinks", "Toast", "Kuih", "Rice"]) await expect(tabs.getByRole("tab", { name })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Scan" })).toHaveAttribute("href", "/scan");

  await page.getByRole("button", { name: "Add Kopi O" }).click();
  await page.getByRole("button", { name: "Add Kopi O" }).click();
  await page.getByRole("button", { name: "Add Roti bakar kaya" }).click();
  await expect(page.getByText("3 items")).toBeVisible();
  await expect(amount(page, "RM 12.50")).toBeVisible();

  await page.getByRole("button", { name: "One less Kopi O" }).click();
  await expect(page.getByText("2 items")).toBeVisible();
  await expect(amount(page, "RM 9.00")).toBeVisible();

  await page.getByRole("button", { name: "One less Kopi O" }).click();
  await page.getByRole("button", { name: "One less Roti bakar kaya" }).click();
  await expect(page.getByRole("button", { name: "Pay with Splashz" })).toHaveCount(0);
});

test("signed out, Pay says sign-in isn't set up instead of pretending", async ({ page }) => {
  await page.goto(MENU);
  await page.getByRole("button", { name: "Add Teh tarik" }).click();
  await page.getByRole("button", { name: "Pay with Splashz" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Sign-in isn't set up on this server yet.");
});

test("review step, then the approve sheet with the bill, the checks and a passed test run; the test wallet can't sign", async ({ page }) => {
  await signInForCheckout(page);
  let quoted: Record<string, unknown> | null = null;
  let sent: Record<string, unknown> | null = null;
  await fakeApi(page, {
    "/api/orders/quote": async (route) => {
      quoted = route.request().postDataJSON();
      await json(route, review(1250, [
        { itemId: "a", name: "Kopi O", qty: 2, unitSen: 350 },
        { itemId: "b", name: "Roti bakar kaya", qty: 1, unitSen: 550 },
      ]));
    },
    "/api/orders": async (route) => {
      sent = route.request().postDataJSON();
      await json(route, checkout(1250), 201);
    },
  });

  await page.goto(MENU);
  await page.getByRole("button", { name: "Add Kopi O" }).click();
  await page.getByRole("button", { name: "Add Kopi O" }).click();
  await page.getByRole("button", { name: "Add Roti bakar kaya" }).click();
  await page.getByRole("button", { name: "Pay with Splashz" }).click();

  // The review: order lines, pay-with choices, checks.
  await expect(page.getByRole("heading", { name: "Pay Kopi Corner" })).toBeVisible();
  expect(quoted).toMatchObject({ shop: "kopi-corner", table: "7", payer: E2E_WALLET });
  await expect(page.getByText("Your order · Table 7")).toBeVisible();
  await expect(page.getByText("2 × Kopi O")).toBeVisible();
  const myrc = page.getByRole("radio", { name: /MYRC/ });
  await expect(myrc).toBeDisabled();
  await expect(myrc).toContainText("Not on devnet");
  const usdcOption = page.getByRole("radio", { name: /USDC/ });
  await expect(usdcOption).toHaveAttribute("aria-checked", "true");
  await expect(usdcOption).toContainText("USDC 2.98");
  await expect(usdcOption).toContainText("Direct · no conversion");
  await expect(usdcOption).toContainText("25.00 left");
  await expect(page.getByText("Rate: 1 USDC = RM 4.19")).toBeVisible();
  await expect(page.getByText("No swap needed")).toBeVisible();
  await expect(page.getByText("Shop wallet matches Splash Menus listing")).toBeVisible();
  await expect(page.getByText("You review and approve on the next step")).toBeVisible();
  await page.getByRole("button", { name: "Pay RM 12.50" }).click();

  const s = sheet(page, "Pay Kopi Corner");
  await expect(s).toBeVisible();
  expect(sent).toMatchObject({ shop: "kopi-corner", table: "7", payer: E2E_WALLET, payWith: "USDC" });
  expect((sent as unknown as { items: unknown[] }).items).toHaveLength(2);

  await expect(amount(s, "RM 12.50")).toBeVisible();
  await expect(s.getByText("Demo shop by Move Labs · Table 7")).toBeVisible();
  await expect(s.getByText("2.98 USDC from your wallet")).toBeVisible();
  await expect(s.getByText("RM 12.50 as USDC")).toBeVisible();
  await expect(s.getByText("Free for you")).toBeVisible();
  await expect(s.getByText("Price, liquidity and shop wallet checked")).toBeVisible();
  await expect(s.getByText("Test run passed: sends exactly 2.98 USDC")).toBeVisible();
  await expect(s.getByText("Only you can approve this.")).toBeVisible();

  await s.getByRole("button", { name: "Transaction details" }).click();
  await expect(s.getByText("SPL-ord_e2e_1")).toBeVisible();
  await expect(s.getByText("#0042 · Table 7")).toBeVisible();
  await expect(s.getByText(`Your wallet · ${E2E_WALLET.slice(0, 4)}…${E2E_WALLET.slice(-4)}`)).toBeVisible();
  await expect(s.getByText(`Kopi Corner · ${E2E_SHOP_WALLET.slice(0, 4)}…${E2E_SHOP_WALLET.slice(-4)}`)).toBeVisible();
  await expect(s.getByText("verified", { exact: true })).toBeVisible();
  await expect(s.getByText("None, paid in USDC")).toBeVisible();
  await expect(s.getByText("1 USDC = RM 4.19 · CoinGecko")).toBeVisible();
  await expect(s.getByText("Paid by Splash")).toBeVisible();
  await expect(s.getByText("RM 0.00")).toBeVisible();

  await s.getByRole("button", { name: "Confirm payment" }).click();
  await expect(s.getByRole("alert")).toContainText("watch-only test wallet");
  await expect(s.getByRole("alert")).toContainText("no money moved");
  await expect(page).toHaveURL(new RegExp(`${MENU}$`));

  // Escape closes the sheet; the review and the cart are still there.
  await page.keyboard.press("Escape");
  await expect(s).toBeHidden();
  await page.getByRole("button", { name: "Back to the menu" }).click();
  await expect(page.getByText("3 items")).toBeVisible();
});

test("not enough money: the token is disabled and Add money shows", async ({ page }) => {
  await signInForCheckout(page);
  await fakeApi(page, {
    "/api/orders/quote": (route) => json(route, review(15000)),
    "/api/balances": {
      owner: E2E_WALLET,
      tokens: [{ symbol: "USDC", mint: DEVNET_USDC, decimals: 6, name: "US dollar stablecoin (devnet)", base: "1000000", sen: "419" }],
      totalSen: "419",
      myrPerUsdc: MYR_PER_USDC,
      priceAsOf: NOW(),
      priceStale: false,
    },
  });
  await page.goto(MENU);
  await page.getByRole("button", { name: "Add Teh tarik" }).click();
  await page.getByRole("button", { name: "Pay with Splashz" }).click();
  await expect(page.getByRole("radio", { name: /USDC/ })).toContainText("Not enough");
  await expect(page.getByRole("radio", { name: /USDC/ })).toBeDisabled();
  await expect(page.getByText("Not enough money for this order")).toBeVisible();
  await expect(page.getByRole("link", { name: "Add money" })).toHaveAttribute("href", "/add");
  await expect(page.getByRole("button", { name: "Pay RM 150.00" })).toBeDisabled();
});

test("a failed test run blocks paying and says no money moved", async ({ page }) => {
  await signInForCheckout(page);
  await fakeApi(page, {
    "/api/orders/quote": (route) => json(route, review(400)),
    "/api/orders": (route) => json(route, checkout(400, { ok: false, error: "Not enough money in your wallet" }), 201),
  });
  await page.goto(MENU);
  await page.getByRole("button", { name: "Add Teh tarik" }).click();
  await page.getByRole("button", { name: "Pay with Splashz" }).click();
  await page.getByRole("button", { name: "Pay RM 4.00" }).click();

  const s = sheet(page, "Pay Kopi Corner");
  await expect(s.getByRole("alert")).toHaveText("Not enough money in your wallet No money moved.");
  await expect(s.getByRole("button", { name: "Confirm payment" })).toHaveCount(0);
  await s.getByRole("button", { name: "Cancel" }).click();
  await expect(s).toBeHidden();
});

test("a server refusal shows its reason on the menu", async ({ page }) => {
  await signInForCheckout(page);
  await fakeApi(page, { "/api/orders/quote": (route) => json(route, { error: "Orders are capped at RM 200 for now." }, 400) });
  await page.goto(MENU);
  await page.getByRole("button", { name: "Add Nasi lemak ayam" }).click();
  await page.getByRole("button", { name: "Pay with Splashz" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Orders are capped at RM 200 for now.");
});

test("takeaway: the menu says Takeaway instead of a table", async ({ page }) => {
  await page.goto("/m/kopi-corner/t/takeaway");
  await expect(page.getByText("Takeaway", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Kopi Corner" })).toBeVisible();
});

test("a bad table or unknown shop is a 404", async ({ page }) => {
  expect((await page.goto("/m/kopi-corner/t/not_a_table"))?.status()).toBe(404);
  expect((await page.goto("/m/no-such-shop/t/1"))?.status()).toBe(404);
});

test("café owner view: demo feed, today's takings and Move to Earn", async ({ page }) => {
  await page.goto("/shop/kopi-corner");
  await expect(page.getByRole("heading", { name: "Kopi Corner" })).toBeVisible();
  await expect(page.getByRole("note").filter({ hasText: "Demo shop by Move Labs" })).toBeVisible();
  await expect(page.getByText(/Owner view · (live|updating every 3 s)/)).toBeVisible();
  await expect(page.getByText(/Today's takings · \d+ orders?/)).toBeVisible();
  await expect(page.getByText("In your own wallet · arrives in seconds · no Splashz payment fees")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible();
  await expect(page.getByText("At closing: move USDC to Earn")).toBeVisible();
  await expect(page.getByText(/Interest-based, not Shariah-compliant in our assessment · withdraw any time/)).toBeVisible();
});

test("café owner view: Move USDC to Earn shows only when the shop wallet has USDC, with the live rate", async ({ page }) => {
  await fakeApi(page, {
    "/api/balances": (route) =>
      json(route, {
        owner: E2E_SHOP_WALLET,
        tokens: [{ symbol: "USDC", mint: DEVNET_USDC, decimals: 6, name: "US dollar stablecoin (devnet)", base: "31520000", sen: "13206" }],
        totalSen: "13206",
        myrPerUsdc: MYR_PER_USDC,
        priceAsOf: NOW(),
        priceStale: false,
      }),
    "/api/yields": { vaults: [{ slug: "jupiter-lend-usdc", apyBps: 380, apy30dBps: 360, tvlUsd: 1, asOf: NOW() }], available: true, stale: false, source: "DeFiLlama", asOf: NOW() },
  });
  await page.goto("/shop/kopi-corner");
  await expect(page.getByText("MYRC stays for change and costs · ~3.8% a year on USDC, variable")).toBeVisible();
  await expect(page.getByText(/31\.52 USDC in the shop wallet/)).toBeVisible();
  await page.getByRole("link", { name: "Move USDC to Earn" }).click();
  await expect(page).toHaveURL(/\/grow\?deposit=all$/);
});

test("café owner view: no USDC in the shop wallet, no Move button", async ({ page }) => {
  await fakeApi(page, {
    "/api/balances": { owner: E2E_SHOP_WALLET, tokens: [], totalSen: "0", myrPerUsdc: MYR_PER_USDC, priceAsOf: NOW(), priceStale: false },
  });
  await page.goto("/shop/kopi-corner");
  await expect(page.getByText("At closing: move USDC to Earn")).toBeVisible();
  await expect(page.getByRole("link", { name: "Move USDC to Earn" })).toHaveCount(0);
  await expect(page.getByText("Your takings are in MYRC. Earn takes USDC, so there's nothing to move yet.")).toBeVisible();
});

test("café owner view: order rows show the pay token and time, and Mark served works", async ({ page }) => {
  const order = (id: string, seq: number, table: string, paidAt: string, servedAt: string | null) => ({
    id,
    orderSeq: seq,
    status: "paid",
    table,
    lines: [{ itemId: "a", name: "Kopi O", qty: 2, unitSen: 350, lineSen: 700 }],
    totalSen: 700,
    settleMint: DEVNET_USDC,
    settleAmountBase: "1670000",
    payMint: DEVNET_USDC,
    payAmountBase: "1670000",
    payRateMicro: "4190000",
    txSig: null,
    createdAt: paidAt,
    paidAt,
    servedAt,
    shop: { slug: "kopi-corner", name: "Kopi Corner", isDemo: true },
  });
  const snapshot = {
    shop: { slug: "kopi-corner", name: "Kopi Corner", isDemo: true },
    orders: [order("ord_e2ea", 418, "4", "2026-12-04T01:10:00Z", null), order("ord_e2eb", 416, "takeaway", "2026-12-04T00:55:00Z", "2026-12-04T01:00:00Z")],
    takings: { count: 2, totalSen: 1400, byMint: { [DEVNET_USDC]: "31520000" } },
  };
  let served: string | null = null;
  await fakeApi(page, {
    // One snapshot, and a long retry so the stream doesn't replay it mid-test.
    "/api/shops/kopi-corner/feed": (route) =>
      route.fulfill({ status: 200, contentType: "text/event-stream", body: `retry: 600000\nevent: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n` }),
    "/api/orders/ord_e2ea/served": async (route) => {
      served = route.request().url();
      await json(route, { order: { ...snapshot.orders[0], servedAt: "2026-12-04T01:20:00Z" } });
    },
  });
  await page.goto("/shop/kopi-corner");
  await expect(page.getByText("USDC 31.52 ≈ RM 132.06")).toBeVisible();
  const first = page.getByRole("listitem").filter({ hasText: "#0418" });
  await expect(first).toContainText("Table 4");
  await expect(first).toContainText("New");
  await expect(first).toContainText("Paid 9:10 am · in USDC");
  const second = page.getByRole("listitem").filter({ hasText: "#0416" });
  await expect(second).toContainText("Takeaway");
  await expect(second).toContainText("Served");
  await expect(second.getByRole("button", { name: /served/ })).toHaveCount(0);

  await first.getByRole("button", { name: "Mark order 0418 served" }).click();
  await expect(first).toContainText("Served");
  await expect(first.getByRole("button", { name: /served/ })).toHaveCount(0);
  expect(served).toContain("/api/orders/ord_e2ea/served");
});
