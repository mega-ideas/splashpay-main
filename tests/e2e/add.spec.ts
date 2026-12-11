import { test, expect, signIn, fakeApi, json, NOW } from "./fixtures/api";
import { DEVNET_USDC, E2E_WALLET } from "./fixtures/addresses";
import { sheet } from "./fixtures/ui";

// Add money (spec 5.3). Deposits and convert offers come from the chain, so
// they're faked with realistic answers; the screen's rules are real.

const SIG = "5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW";

function dep(over: Record<string, unknown>) {
  return {
    id: "dep_e2e1",
    txSig: SIG,
    mint: DEVNET_USDC,
    symbol: "USDC",
    decimals: 6,
    // 20 USDC = RM 83.80 at 4.19.
    amountBase: "20000000",
    sen: "8380",
    from: "9xQ2",
    sourceKind: null,
    screening: "checking",
    state: "checking",
    needsSource: true,
    at: NOW(),
    ...over,
  };
}

const deposits = (items: unknown[]) => ({ items, scanError: null, checkWindowMs: 300000, screening: "US Treasury OFAC sanctions list" });

test("signed out: asks to sign in and says Splashz never holds your money", async ({ page }) => {
  await page.goto("/add");
  await expect(page.getByText("Sign in to add money")).toBeVisible();
  await expect(page.getByText("Splashz never holds your money.")).toBeVisible();
  await expect(page.getByText("Sign-in isn't available right now. Try again in a few minutes.")).toBeVisible();
});

test("your address, an empty deposits list, and the honest check copy", async ({ page }) => {
  await signIn(page);
  await page.goto("/add");
  await expect(page.getByRole("img", { name: "QR code of your Solana address" })).toBeVisible();
  await expect(page.getByText(E2E_WALLET, { exact: true })).toBeVisible();
  await expect(page.getByText("USDC on Solana devnet only")).toBeVisible();
  await expect(page.getByText(/Nothing yet\. Money you add shows here/)).toBeVisible();
  const checked = page.getByRole("region", { name: "Every deposit is checked first" });
  await expect(checked.getByText(/lands in your own wallet straight away/)).toBeVisible();
  await expect(checked.getByText(/US Treasury sanctions list · up to about 5 minutes/)).toBeVisible();
  await expect(checked.getByText("Only wallets you linked count as yours")).toBeVisible();
  await expect(checked.getByText("Spam tokens are ignored, never swapped")).toBeVisible();
  await expect(page.getByRole("link", { name: "Show my Solana address" })).toHaveAttribute("href", "/receive");
  // Devnet: no Jupiter, so no convert section at all.
  await expect(page.getByRole("heading", { name: "Convert to USDC?" })).toHaveCount(0);
  // Card and Apple Pay top-up is mainnet only and flagged off: the section isn't shown at all (round 1).
  await expect(page.getByRole("region", { name: "With a debit card or Apple Pay" })).toHaveCount(0);
  await expect(page.getByText("Buy USDC with your card")).toHaveCount(0);
});

test("deposits: checking, ready and not accepted; an unknown source asks where it came from", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, {
    "/api/deposits": deposits([
      dep({}),
      dep({ id: "dep_e2e2", from: "Ab12", sourceKind: "linked", screening: "clear", state: "ready", needsSource: false, amountBase: "5000000", sen: "2095" }),
      dep({ id: "dep_e2e3", from: "Bad1", screening: "flagged", state: "rejected", needsSource: false, amountBase: "1000000", sen: "419" }),
    ]),
  });
  await page.goto("/add");

  const list = page.getByRole("region", { name: "Recent deposits" });
  const checking = list.getByRole("listitem", { name: "RM 83.80 USDC, Checking" });
  await expect(checking.getByText("+RM 83.80")).toBeVisible();
  await expect(checking.getByText("From ··9xQ2")).toBeVisible();
  await expect(checking.getByText("Checking", { exact: true })).toBeVisible();
  await expect(checking.getByText("Where did this come from?")).toBeVisible();
  await expect(checking.getByText(/It's in your wallet now/)).toBeVisible();
  await expect(checking.getByRole("link", { name: "My own wallet" })).toHaveAttribute("href", "/add/link");

  await expect(list.getByRole("listitem", { name: "RM 20.95 USDC, Ready" })).toBeVisible();
  const rejected = list.getByRole("listitem", { name: "RM 4.19 USDC, Not accepted" });
  await expect(rejected.getByText(/It's still in your own wallet/)).toBeVisible();
  await expect(rejected.getByText("Where did this come from?")).toHaveCount(0);

  // Declaring the source needs the wallet's signature; the test wallet can't.
  await checking.getByRole("group", { name: "Where this deposit came from" }).getByRole("button", { name: "My Hata" }).click();
  await expect(checking.getByRole("alert")).toContainText("watch-only test wallet");
});

test("a known source shows only the wait, not the question", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/deposits": deposits([dep({ sourceKind: "splash_user", needsSource: false })]) });
  await page.goto("/add");
  const row = page.getByRole("listitem", { name: "RM 83.80 USDC, Checking" });
  await expect(row.getByText(/Splashz can use it once the check is done \(about 5 minutes\)/)).toBeVisible();
  await expect(row.getByText("Where did this come from?")).toHaveCount(0);
});

test("convert to USDC: only liquid tokens, approve sheet, and the test wallet can't sign", async ({ page }) => {
  await signIn(page);
  let asked: Record<string, unknown> | null = null;
  const mint = "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R";
  await fakeApi(page, {
    "/api/convert": {
      available: true,
      reason: null,
      offers: [
        { mint, name: "Example Token", symbol: "EXT", imageUrl: null, decimals: 6, amountBase: "50000000", sen: "2500", state: "ready" },
        { mint: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU", name: "New Token", symbol: "NEW", imageUrl: null, decimals: 6, amountBase: "1000000", sen: "900", state: "checking" },
      ],
    },
    "/api/convert/build": async (route) => {
      asked = route.request().postDataJSON();
      await json(route, {
        wire: "AAAA",
        simulation: { ok: true, error: null, unitsConsumed: 120000, logs: [] },
        lastValidBlockHeight: "1",
        mint,
        symbol: "EXT",
        decimals: 6,
        inBase: "50000000",
        outBase: "5960000",
        minOutBase: "5900000",
        sen: "2500",
        route: "Orca → Raydium",
        priceAsOf: NOW(),
      });
    },
  });
  await page.goto("/add");
  const section = page.getByRole("region", { name: "Convert to USDC?" });
  await expect(section.getByText("50 EXT")).toBeVisible();
  await expect(section.getByText("≈ RM 25.00 · Example Token")).toBeVisible();
  // A token from a deposit still being checked can't be converted yet.
  await expect(section.getByRole("button", { name: "Convert NEW to USDC" })).toHaveCount(0);
  await expect(section.getByText("Checking", { exact: true })).toBeVisible();

  await section.getByRole("button", { name: "Convert EXT to USDC" }).click();
  expect(asked).toEqual({ owner: E2E_WALLET, mint });
  const s = sheet(page, "Convert to USDC");
  await expect(s.getByText("EXT → USDC")).toBeVisible();
  await expect(s.getByText("50 EXT → about 5.96 USDC")).toBeVisible();
  await expect(s.getByText("5.90 USDC")).toBeVisible();
  await expect(s.getByText("Your own USDC account")).toBeVisible();
  await expect(s.getByText("Test run passed")).toBeVisible();
  await s.getByRole("button", { name: "Convert to USDC" }).click();
  await expect(s.getByRole("alert")).toContainText("watch-only test wallet");
});

test("ways to add: Hata and BLOX guides, a friend; no card row while top-up is off", async ({ page }) => {
  await signIn(page);
  await page.goto("/add");
  const ways = page.getByRole("region", { name: "Ways to add" });
  await expect(ways.getByRole("link", { name: /From my own wallet/ })).toHaveAttribute("href", "/add/link");
  await expect(ways.getByRole("link", { name: /From a friend.*@sky/ })).toHaveAttribute("href", "/receive");
  await expect(ways.locator('[aria-disabled="true"]')).toHaveCount(0);
  await expect(ways.getByText("Card or Apple Pay")).toHaveCount(0);
  await expect(ways.getByText("Coming soon")).toHaveCount(0);

  // Hata comes first and is marked the easiest way in.
  const hataRow = ways.getByRole("button", { name: /From Hata/ });
  await expect(hataRow).toContainText("Easiest");
  await expect(ways.getByRole("listitem").first()).toContainText("From Hata");

  await hataRow.click();
  const hata = sheet(page, "Add from Hata");
  await expect(hata.getByText("Pick the Solana network. Other networks won't arrive.")).toBeVisible();
  await expect(hata.getByText(/tap “My Hata” on the deposit/)).toBeVisible();
  await expect(hata.getByText(E2E_WALLET, { exact: true })).toBeVisible();
  await expect(hata.getByText(/This is a devnet build/)).toBeVisible();
  await hata.getByRole("button", { name: "Done" }).click();
  await expect(hata).toBeHidden();

  await ways.getByRole("button", { name: /MYRC from BLOX/ }).click();
  const blox = sheet(page, "MYRC from BLOX");
  await expect(blox.getByText("Withdraw MYRC on the Solana network to your Splashz address below.")).toBeVisible();
  await expect(blox.getByText(/Splashz doesn't connect to it/)).toBeVisible();
});

test("?guide=blox opens the BLOX guide straight away (from Link wallet)", async ({ page }) => {
  await signIn(page);
  await page.goto("/add?guide=blox");
  await expect(sheet(page, "MYRC from BLOX")).toBeVisible();
});

test("Home names the linked wallet a deposit came from", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, {
    "/api/activity": {
      items: [
        { kind: "deposit", at: NOW(), id: "dep_e2e5", from: "7Qm2", source: "linked", wallet: "phantom", symbol: "USDC", decimals: 6, amountBase: "20000000", sen: "8380", txSig: SIG, state: "checking" },
      ],
    },
  });
  await page.goto("/");
  await expect(page.getByRole("listitem").filter({ hasText: "From your Phantom" })).toBeVisible();
});

test("Home shows a deposit that's still being checked", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, {
    "/api/activity": {
      items: [{ kind: "deposit", at: NOW(), id: "dep_e2e1", from: "9xQ2", symbol: "USDC", decimals: 6, amountBase: "20000000", sen: "8380", txSig: SIG, state: "checking" }],
    },
  });
  await page.goto("/");
  const row = page.getByRole("listitem").filter({ hasText: "From ··9xQ2" });
  await expect(row.getByText("+83.80")).toBeVisible();
  await expect(row.getByText("Checking")).toBeVisible();
  await expect(row.getByRole("link")).toHaveAttribute("href", "/add");
});
