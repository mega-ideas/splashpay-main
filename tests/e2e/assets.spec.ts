import { test, expect, fakeApi, signIn, json, NOW } from "./fixtures/api";
import { E2E_WALLET } from "./fixtures/addresses";
import { amount } from "./fixtures/ui";

const SIG = "5".repeat(88);

// Peg check answers (CoinGecko is never reached from a test).
const held = (symbol: string, peg: "USD" | "MYR") => ({
  symbol,
  peg,
  status: "held",
  price: "100010000",
  currentBps: 1,
  maxBps: 22,
  samples: 168,
  days: 7,
  bandBps: 100,
  series: [-5, 3, 10, -22, 4, 1],
  asOf: NOW(),
  stale: false,
  reason: null,
  source: "CoinGecko",
});

const unavailable = (symbol: string, peg: "USD" | "MYR") => ({
  ...held(symbol, peg),
  status: "unavailable",
  price: null,
  currentBps: null,
  maxBps: null,
  samples: 0,
  series: [],
  reason: "CoinGecko didn't answer, so we can't check the peg right now.",
});

test("signed out: asks to sign in, says it isn't set up here", async ({ page }) => {
  await page.goto("/assets");
  await expect(page.getByRole("heading", { name: "Sign in to see your assets" })).toBeVisible();
  await expect(page.getByText("Sign-in isn't available right now. Try again in a few minutes.")).toBeVisible();
});

test("assets: balance in RM or US$, tokens; no Fiat tab (round 1)", async ({ page }) => {
  await signIn(page);
  await page.goto("/assets");
  // 25 USDC at RM 4.19 (faked CoinGecko rate).
  await expect(amount(page, "RM 104.75")).toBeVisible();
  const list = page.getByRole("list", { name: "Your tokens" });
  const usdc = list.getByRole("link", { name: /USDC/ });
  await expect(usdc).toContainText("25.00");
  await expect(usdc).toContainText("≈ RM 104.75");

  // The MYR/USD switch became the display-currency chip (16 Dec 2026): one
  // setting for the whole app rather than a per-screen toggle.
  await page.getByRole("button", { name: /^Show amounts in/ }).click();
  await page.getByRole("dialog", { name: "Show amounts in" }).getByRole("radio", { name: /^USD/ }).click();
  await expect(amount(page, "US$ 25.00")).toBeVisible();
  await expect(usdc).toContainText("≈ US$ 25.00");
  await expect(page.getByText(/Price data by CoinGecko/)).toBeVisible();

  // Cash accounts exist now, as a concept behind a flag (15 Dec 2026), so
  // this no longer asserts the absence of tabs. What it still guards is the
  // thing that mattered: the crypto tab is what you land on, and it makes no
  // claim about money Splashz cannot hold.
  await expect(page.getByRole("tab", { name: "crypto" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("list", { name: "Your tokens" })).toBeVisible();
  for (const gone of ["Fiat", "RM and USD accounts", "Coming soon"]) await expect(page.getByText(gone, { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "On Solana" })).toBeVisible();

  // "Deposit" was renamed to "Add money" (15 Dec 2026), so this screen, Home's
  // tile and the screen it opens all call one thing by one name.
  await expect(page.getByRole("link", { name: /Add money/ })).toHaveAttribute("href", "/add");
  await expect(page.getByRole("link", { name: "Cash out", exact: true })).toHaveAttribute("href", "/cash-out");
});

test("assets shortcuts: Earn explores Earn, cash out to your own exchange, Add; no Shariah funds (round 1)", async ({ page }) => {
  await signIn(page);
  await page.goto("/assets");
  // Scoped to main: the nav has an Earn tab too since round 1.
  await expect(page.getByRole("main").getByRole("link", { name: /^Earn/ })).toHaveAttribute("href", "/grow/explore");
  // The "More with your money" nav is gone (15 Dec 2026): Add money and Cash
  // out each appeared twice on this screen, as pills on the balance card and
  // again as tiles below, under three names for two destinations. The pills
  // stayed, so the destinations are asserted there and the absences are
  // scoped to the screen rather than to a nav that no longer exists.
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "Cash out", exact: true })).toHaveAttribute("href", "/cash-out");
  await expect(main.getByRole("link", { name: /Add money/ })).toHaveAttribute("href", "/add");
  await expect(main.getByRole("link", { name: /Shariah funds/ })).toHaveCount(0);
  await expect(main.getByText("Coming soon")).toHaveCount(0);
});

test("a token row opens its detail: balance, peg check, its own activity", async ({ page }) => {
  await signIn(page);
  let pegUrl = "";
  await fakeApi(page, {
    "/api/peg": (route) => {
      pegUrl = route.request().url();
      return json(route, held("USDC", "USD"));
    },
    "/api/activity": {
      items: [
        { kind: "received", at: NOW(), id: `tx_${SIG}`, who: "@aisyah", symbol: "USDC", decimals: 6, amountBase: "5000000", sen: "2095", txSig: SIG },
        { kind: "sent", at: NOW(), id: "t2", who: "@ravi_k", symbol: "USDT", decimals: 6, amountBase: "1000000", sen: "419", txSig: null },
      ],
    },
  });
  await page.goto("/assets");
  await page.getByRole("list", { name: "Your tokens" }).getByRole("link", { name: /USDC/ }).click();
  await expect(page).toHaveURL(/\/assets\/USDC$/);
  await expect(page.getByRole("heading", { name: "USDC", level: 1 })).toBeVisible();

  await expect(page.getByText("US dollar stablecoin · USDC")).toBeVisible();
  await expect(amount(page, "25.00")).toBeVisible();
  await expect(page.getByText(`≈ RM 104.75 · wallet ··${E2E_WALLET.slice(-4)}`)).toBeVisible();
  await expect(page.getByText(/isn't a bank deposit/)).toBeVisible();

  expect(new URL(pegUrl).searchParams.get("symbol")).toBe("USDC");
  await expect(page.getByText("1 USDC = US$ 1.000")).toBeVisible();
  await expect(page.getByText("Held within ±1.00% of its peg · last 7 days")).toBeVisible();
  await expect(page.getByText(/Price data by CoinGecko/)).toBeVisible();

  const activity = page.getByRole("list", { name: "USDC activity" });
  await expect(activity.getByText("From @aisyah")).toBeVisible();
  await expect(activity.getByText("+5.00")).toBeVisible();
  await expect(activity.getByText("@ravi_k")).toHaveCount(0);
  // A receive opens its lasting receipt, not Solscan.
  await expect(activity.getByRole("link", { name: /From @aisyah/ })).toHaveAttribute("href", `/receipt/send/tx_${SIG}`);

  const actions = page.getByRole("navigation", { name: "USDC actions" });
  await expect(actions.getByRole("link", { name: "Earn" })).toHaveAttribute("href", "/grow/explore");
  await expect(actions.getByRole("link", { name: "Send" })).toHaveAttribute("href", "/send?token=USDC");
});

test("peg check that can't load says so, never guesses 1.00", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/peg": unavailable("USDC", "USD") });
  await page.goto("/assets/usdc");
  await expect(page.getByText("CoinGecko didn't answer, so we can't check the peg right now.")).toBeVisible();
  await expect(page.getByText("1 USDC = US$ 1.000")).toHaveCount(0);
});

test("peg API down: honest error", async ({ page }) => {
  await fakeApi(page, { "/api/peg": (route) => json(route, { error: "Prices from CoinGecko are unavailable right now." }, 503) });
  await page.goto("/assets/USDT");
  await expect(page.getByText(/Couldn't load the peg check from CoinGecko right now/)).toBeVisible();
  await expect(page.getByText("US dollar stablecoin · USDT")).toBeVisible();
});

test("MYRC detail on devnet: peg in RM, no balance claimed, no Shariah claim", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/peg": held("MYRC", "MYR") });
  await page.goto("/assets/MYRC");
  await expect(page.getByText("Ringgit stablecoin · MYRC")).toBeVisible();
  await expect(page.getByText(/MYRC isn't on devnet in this app/)).toBeVisible();
  await expect(page.getByText("1 MYRC = RM 1.000")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "MYRC actions" }).getByRole("link", { name: "Earn" })).toHaveAttribute("href", "/grow/explore");
  expect(await page.locator("body").innerText()).not.toMatch(/shariah/i);
});

test("unknown coin is a 404", async ({ page }) => {
  const res = await page.goto("/assets/DOGE");
  expect(res?.status()).toBe(404);
});
