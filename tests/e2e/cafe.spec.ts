import { test, expect, signIn, fakeApi, json, MYR_PER_USDC, NOW } from "./fixtures/api";
import { DEVNET_USDC, E2E_WALLET } from "./fixtures/addresses";
import { amount, sheet } from "./fixtures/ui";

// The hero flow on devnet: the demo shop's menu, a cart, the quote from the
// server and the approve sheet. The server's quote needs CoinGecko and a
// devnet simulation, so POST /api/orders is faked with a realistic answer;
// the menu itself is real, from the seeded test database.

const MENU = "/m/kopi-corner/t/7";
const usdc = { symbol: "USDC", mint: DEVNET_USDC, decimals: 6, tokenProgram: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", peg: "USD", name: "US dollar stablecoin (devnet)", badge: "var(--orb-blue)" };

function checkout(totalSen: number, simulation: { ok: boolean; error: string | null } = { ok: true, error: null }) {
  // RM 12.50 / 4.19 = 2.983293 USDC.
  const base = String((BigInt(totalSen) * 10n ** 6n * 10n ** 8n) / BigInt(MYR_PER_USDC) / 100n);
  return {
    orderId: "ord_e2e_1",
    orderSeq: 42,
    memo: "SPL-ord_e2e_1",
    shop: { slug: "kopi-corner", name: "Kopi Corner", isDemo: true, table: "7" },
    lines: [],
    quote: {
      ok: true,
      totalSen,
      myrPerUsdc: MYR_PER_USDC,
      source: "CoinGecko",
      asOf: NOW(),
      stale: false,
      settle: { token: usdc, amountBase: base },
      pay: { token: usdc, estimateBase: base },
      swap: false,
      checks: [
        { ok: true, label: "Price", detail: "Live CoinGecko price" },
        { ok: true, label: "USDC peg", detail: "0.01% from US$1" },
      ],
    },
    route: null,
    transaction: { wire: "AAAA", simulation: { ...simulation, unitsConsumed: 41000, logs: [] }, lastValidBlockHeight: "1" },
    expiresAt: new Date(Date.now() + 120_000).toISOString(),
  };
}

test("the demo shop's menu is labelled and builds a cart", async ({ page }) => {
  await page.goto(MENU);
  await expect(page.getByRole("note").filter({ hasText: "Demo shop by Move Labs" })).toBeVisible();
  await expect(page.getByText("Table 7")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Kopi Corner" })).toBeVisible();
  await expect(page.getByText("Black coffee, local roast · RM 3.50")).toBeVisible();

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
  await expect(page.getByRole("button", { name: "Pay with Splash" })).toHaveCount(0);
});

test("signed out, Pay says sign-in isn't set up instead of pretending", async ({ page }) => {
  await page.goto(MENU);
  await page.getByRole("button", { name: "Add Teh tarik" }).click();
  await page.getByRole("button", { name: "Pay with Splash" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Sign-in isn't set up on this server yet.");
});

test("approve sheet shows the bill, the checks and a passed test run; the test wallet can't sign", async ({ page }) => {
  await signIn(page);
  let sent: Record<string, unknown> | null = null;
  await fakeApi(page, {
    "/api/orders": async (route) => {
      sent = route.request().postDataJSON();
      await json(route, checkout(1250), 201);
    },
  });

  await page.goto(MENU);
  await page.getByRole("button", { name: "Add Kopi O" }).click();
  await page.getByRole("button", { name: "Add Kopi O" }).click();
  await page.getByRole("button", { name: "Add Roti bakar kaya" }).click();
  await page.getByRole("button", { name: "Pay with Splash" }).click();

  const s = sheet(page, "Pay Kopi Corner");
  await expect(s).toBeVisible();
  expect(sent).toMatchObject({ shop: "kopi-corner", table: "7", payer: E2E_WALLET });
  expect((sent as unknown as { items: unknown[] }).items).toHaveLength(2);

  await expect(amount(s, "RM 12.50")).toBeVisible();
  await expect(s.getByText("Demo shop by Move Labs · Table 7")).toBeVisible();
  await expect(s.getByText("2.98 USDC")).toBeVisible();
  await expect(s.getByText("→ straight to the café")).toBeVisible();
  await expect(s.getByText("1 USDC = RM 4.19 · CoinGecko")).toBeVisible();
  await expect(s.getByText("Paid by Splash")).toBeVisible();
  await expect(s.getByText("RM 0.00")).toBeVisible();
  await expect(s.getByText("Price, peg and liquidity checked")).toBeVisible();
  await expect(s.getByText("Test run passed")).toBeVisible();

  await s.getByRole("button", { name: "Transaction details" }).click();
  await expect(s.getByText("SPL-ord_e2e_1")).toBeVisible();
  await expect(s.getByText("#0042 · Table 7")).toBeVisible();
  await expect(s.getByText("Kopi Corner (its own wallet)")).toBeVisible();

  await s.getByRole("button", { name: "Confirm payment" }).click();
  await expect(s.getByRole("alert")).toContainText("watch-only test wallet");
  await expect(s.getByRole("alert")).toContainText("no money moved");
  await expect(page).toHaveURL(new RegExp(`${MENU}$`));

  // Escape closes the sheet; the cart is still there.
  await page.keyboard.press("Escape");
  await expect(s).toBeHidden();
  await expect(page.getByText("3 items")).toBeVisible();
});

test("a failed test run blocks paying and says no money moved", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, {
    "/api/orders": (route) => json(route, checkout(400, { ok: false, error: "Not enough money in your wallet" }), 201),
  });
  await page.goto(MENU);
  await page.getByRole("button", { name: "Add Teh tarik" }).click();
  await page.getByRole("button", { name: "Pay with Splash" }).click();

  const s = sheet(page, "Pay Kopi Corner");
  await expect(s.getByRole("alert")).toHaveText("Not enough money in your wallet No money moved.");
  await expect(s.getByRole("button", { name: "Confirm payment" })).toHaveCount(0);
  await s.getByRole("button", { name: "Cancel" }).click();
  await expect(s).toBeHidden();
});

test("a server refusal shows its reason on the menu", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/orders": (route) => json(route, { error: "Orders are capped at RM 200 for now." }, 400) });
  await page.goto(MENU);
  await page.getByRole("button", { name: "Add Nasi lemak ayam" }).click();
  await page.getByRole("button", { name: "Pay with Splash" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Orders are capped at RM 200 for now.");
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
  await expect(page.getByText("In your own wallet · arrives in seconds · no Splash fees")).toBeVisible();
  await expect(page.getByText("MYRC stays for change · interest-based, not Shariah")).toBeVisible();
  await page.getByRole("link", { name: "Move" }).click();
  await expect(page).toHaveURL(/\/grow\?deposit=all$/);
});
