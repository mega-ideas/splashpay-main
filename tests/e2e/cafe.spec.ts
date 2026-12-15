import { test, expect, signIn, fakeApi, json, MYR_PER_USDC, NOW } from "./fixtures/api";
import { checkout, review } from "./fixtures/checkout";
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
  await expect(page.getByText("Shop wallet matches Splashz Menus listing")).toBeVisible();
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
  await expect(s.getByText("Under RM 0.01, from your SOL")).toBeVisible();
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
  await expect(s.getByText("Under RM 0.01, from your SOL")).toBeVisible();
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
  // The reason now ends in a full stop of its own (15 Dec 2026), so it does
  // not run into the sentence after it. These two are written apart and read
  // together, which is exactly where a missing stop shows.
  await expect(s.getByRole("alert")).toHaveText("Not enough money in your wallet. No money moved.");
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

// "Diterima": a new payment drops a banner, and with sound on, a chime and
// the amount read aloud. Speech is stubbed so the test can hear it.

const feedOrder = (id: string, seq: number, table: string, totalSen: number, paidAt: string) => ({
  id,
  orderSeq: seq,
  status: "paid",
  table,
  lines: [{ itemId: "a", name: "Kopi O", qty: 2, unitSen: totalSen / 2, lineSen: totalSen }],
  totalSen,
  settleMint: DEVNET_USDC,
  settleAmountBase: "1670000",
  payMint: DEVNET_USDC,
  payAmountBase: "1670000",
  payRateMicro: "4190000",
  txSig: null,
  createdAt: paidAt,
  paidAt,
  servedAt: null,
  shop: { slug: "kopi-corner", name: "Kopi Corner", isDemo: true },
});

/** A feed that holds back one new payment until `release()`. */
async function feedWithNewPayment(page: Page) {
  const shop = { slug: "kopi-corner", name: "Kopi Corner", isDemo: true };
  const before = feedOrder("ord_old", 418, "4", 700, new Date(Date.now() - 60_000).toISOString());
  let released = false;
  await fakeApi(page, {
    "/api/shops/kopi-corner/feed": (route) => {
      const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
      const first = { shop, orders: [before], takings: { count: 1, totalSen: 700, byMint: { [DEVNET_USDC]: "1670000" } } };
      if (!released) return route.fulfill({ status: 200, contentType: "text/event-stream", body: `retry: 250\n${sse("snapshot", first)}` });
      const fresh = feedOrder("ord_new", 419, "7", 1250, new Date().toISOString());
      return route.fulfill({ status: 200, contentType: "text/event-stream", body: `retry: 600000\n${sse("snapshot", first)}${sse("paid", fresh)}` });
    },
  });
  return { release: () => (released = true) };
}

async function stubSpeech(page: Page, voices: { name: string; lang: string }[] = [{ name: "Malay", lang: "ms-MY" }, { name: "English", lang: "en-GB" }]) {
  await page.addInitScript((list) => {
    const w = window as unknown as Record<string, unknown> & { __spoken: { text: string; lang: string }[] };
    w.__spoken = [];
    class Utterance {
      text: string;
      lang = "";
      voice: unknown = null;
      rate = 1;
      volume = 1;
      constructor(text: string) {
        this.text = text;
      }
    }
    const all = list.map((v) => ({ ...v, localService: true, default: false, voiceURI: v.name }));
    const synth = {
      speak: (u: Utterance) => {
        if (u.volume !== 0) w.__spoken.push({ text: u.text, lang: u.lang });
      },
      cancel: () => undefined,
      getVoices: () => all,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };
    Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
    w.SpeechSynthesisUtterance = Utterance;
  }, voices);
}

const spoken = (page: Page) => page.evaluate(() => (window as unknown as { __spoken: { text: string; lang: string }[] }).__spoken);

test("café owner view: a new payment shows a Diterima banner and flash; sound stays off until turned on", async ({ page }) => {
  await stubSpeech(page);
  const feed = await feedWithNewPayment(page);
  await page.goto("/shop/kopi-corner");
  await expect(page.getByRole("listitem").filter({ hasText: "#0418" })).toBeVisible();
  // The first load is never announced.
  await expect(page.getByRole("status").filter({ hasText: "Diterima" })).toHaveCount(0);
  await expect(page.getByRole("switch", { name: "Read payments aloud" })).toHaveAttribute("aria-checked", "false");

  feed.release();
  const banner = page.getByRole("status").filter({ hasText: "Diterima RM 12.50" });
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("Table 7 · #0419");
  await expect(page.getByRole("listitem").filter({ hasText: "#0419" })).toBeVisible();
  expect(await spoken(page)).toEqual([]);
});

test("café owner view: with sound on, each payment is read aloud in Malay, or in English", async ({ page }) => {
  await stubSpeech(page);
  const feed = await feedWithNewPayment(page);
  await page.goto("/shop/kopi-corner");
  await expect(page.getByRole("listitem").filter({ hasText: "#0418" })).toBeVisible();

  await page.getByRole("switch", { name: "Read payments aloud" }).click();
  await expect(page.getByRole("switch", { name: "Read payments aloud" })).toHaveAttribute("aria-checked", "true");
  await expect.poll(() => spoken(page)).toEqual([{ text: "Bunyi dihidupkan.", lang: "ms-MY" }]);
  await expect(page.getByText("Keeps the screen on while sound is on.", { exact: false })).toBeVisible();

  feed.release();
  await expect(page.getByRole("status").filter({ hasText: "Diterima RM 12.50" })).toBeVisible();
  await expect.poll(() => spoken(page)).toContainEqual({ text: "Diterima, dua belas ringgit lima puluh sen.", lang: "ms-MY" });

  await page.getByRole("radio", { name: "English" }).click();
  await expect(page.getByText("A chime, then “Received RM 12.50”")).toBeVisible();
  await page.getByRole("button", { name: "Hear a sample" }).click();
  await expect.poll(() => spoken(page)).toContainEqual({ text: "Received, twelve ringgit fifty sen.", lang: "en-GB" });

  // Remembered on this phone; after a reload one tap starts the sound again.
  await page.reload();
  await expect(page.getByRole("switch", { name: "Read payments aloud" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("radio", { name: "English" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Tap to start the sound" }).click();
  await expect(page.getByRole("button", { name: "Tap to start the sound" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hear a sample" })).toBeVisible();
});

test("café owner view: a phone with no Malay voice reads in English and says so", async ({ page }) => {
  await stubSpeech(page, [{ name: "English", lang: "en-US" }]);
  await page.goto("/shop/kopi-corner");
  await page.getByRole("switch", { name: "Read payments aloud" }).click();
  await expect(page.getByText("This phone has no Malay voice, so it reads in English.")).toBeVisible();
  await expect.poll(() => spoken(page)).toEqual([{ text: "Sound on.", lang: "en-US" }]);
});

test("pay with QR: the order is opened to any wallet, the code is shown, and paying turns it into the receipt", async ({ page }) => {
  await signInForCheckout(page);
  let sent: Record<string, unknown> | null = null;
  let asked = 0;
  await fakeApi(page, {
    "/api/orders/quote": (route) => json(route, review(1250, [{ itemId: "a", name: "Kopi O", qty: 1, unitSen: 350 }])),
    "/api/orders": async (route) => {
      sent = route.request().postDataJSON();
      await json(route, checkout(1250), 201);
    },
    // The sheet watches the order. Stay pending once so the waiting state is
    // real, then pay it.
    "/api/orders/ord_e2e_1/verify": async (route) => {
      asked += 1;
      await json(route, { status: asked === 1 ? "pending" : "paid", order: { id: "ord_e2e_1" } });
    },
  });

  await page.goto(MENU);
  await page.getByRole("button", { name: "Add Kopi O" }).click();
  await page.getByRole("button", { name: "Pay with Splashz" }).click();

  // Both ways of paying are offered under the bill.
  await expect(page.getByRole("button", { name: "Pay RM 12.50" })).toBeVisible();
  const qrButton = page.getByRole("button", { name: "Pay with QR instead" });
  await expect(qrButton).toBeVisible();
  await qrButton.click();

  // The order was opened to any wallet, not bound to this phone's.
  expect(sent).toMatchObject({ shop: "kopi-corner", table: "7", payer: E2E_WALLET, openPayer: true });

  // The sheet: the bill, the code itself, and an honest waiting state.
  const qrSheet = sheet(page, "Pay with QR");
  await expect(qrSheet).toBeVisible();
  await expect(amount(qrSheet, "RM 12.50")).toBeVisible();
  await expect(qrSheet.getByText("Kopi Corner · order #0042")).toBeVisible();
  await expect(qrSheet.getByRole("img", { name: "Solana Pay code for order 42" })).toBeVisible();
  await expect(qrSheet.getByText("Waiting for payment…")).toBeVisible();

  // Paid: the same receipt an on-phone payment produces.
  await page.waitForURL("**/receipt/ord_e2e_1", { timeout: 15_000 });
});
