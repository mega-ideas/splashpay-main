import { test, expect, signIn, signInWithCachedProof, fakeApi, json, defaults, NOW } from "./fixtures/api";
import { E2E_WALLET } from "./fixtures/addresses";
import { amount, sheet } from "./fixtures/ui";

// Grow sub-pages (Explore Earn, vault detail, Your Earn) and the More menu.
// Since round 1 (11 Dec 2026) Explore has two live rows and no compare-only
// vaults, so /api/yields (DeFiLlama) is faked but nothing on screen reads it.
// Jupiter Lend comes through /api/earn (fixtures default: devnet, deposits off).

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

/** One DeFiLlama pool's numbers, keyed into YIELDS.rates by pool id. */
const rate = (apyBps: number, apy30dBps: number, tvlUsd: number) => ({ apyBps, apy30dBps, tvlUsd, asOf: NOW() });

const YIELDS = {
  vaults: [
    row("jupiter-lend-usdc", "Jupiter Lend USDC", "USDC", "lower", 328, 446, 445_455_157, true),
    row("jupiter-lend-usdt", "Jupiter Lend USDT", "USDT", "lower", 425, 430, 14_139_840),
    row("kamino-steakhouse-usdc", "Kamino Steakhouse USDC", "USDC", "lower", 181, 357, 14_244_111),
    row("ondo-usdy", "Ondo USDY", "USDY", "medium", 377, 375, 7_723_843),
    row("kamino-maple-usdc", "Kamino Maple Market USDC", "USDC", "medium", 9, 346, 4_482_225),
    row("kamino-rwa-usdc", "Kamino RWA USDC", "USDC", "higher", 612, 660, 30_717_343),
  ],
  // Earn more prices venues by DeFiLlama pool id, so the fixture carries the
  // real ids from src/lib/yields.ts. Jupiter Lend is deliberately NOT the best
  // USDC rate here: the list has to be able to say so.
  rates: {
    "d783c8df-e2ed-44b4-8317-161ccc1b5f06": rate(325, 447, 445_455_157), // Jupiter Lend USDC, same as /api/earn
    "dde4c16c-504d-470b-9404-006287ce0906": rate(430, 479, 4_695_469), // Save, Main Pool
    "62649c90-e61a-4ffc-ba31-3d754b7461fc": rate(316, 352, 2_203_745), // Kamino, JLP Market
    "52bd72a7-9e81-4112-abb4-71673e8de9bf": rate(532, 514, 275_244_754), // JupSOL
    "3075a746-bdd1-4aac-bcd5-b035abee2622": rate(582, 546, 103_936_311), // Sanctum INF
    "b3f93865-5ec8-4662-90a0-11808e0aa2bd": rate(562, 518, 125_948_448), // Marinade mSOL
    "0e7d0722-9054-4907-8593-567b353c0900": rate(509, 495, 574_466_085), // JitoSOL
  },
  available: true,
  stale: false,
  source: "DeFiLlama",
  asOf: NOW(),
};

const YIELDS_DOWN = {
  ...YIELDS,
  available: false,
  vaults: YIELDS.vaults.map((v) => ({ ...v, apyBps: null, apy30dBps: null, tvlUsd: null, asOf: null })),
  rates: {},
};

test.beforeEach(async ({ page }) => {
  await fakeApi(page, { "/api/yields": YIELDS });
});

test("the Grow tab links to its sub-pages", async ({ page }) => {
  await page.goto("/grow");
  // Round 1: no Shariah funds card and no Pay from Earn card; every Discover card opens something real.
  await expect(page.getByRole("link", { name: /Shariah funds/ })).toHaveCount(0);
  await expect(page.getByText("Coming soon")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Jupiter Lend USDC/ })).toHaveAttribute("href", "/grow/jupiter-lend-usdc");
  await expect(page.getByRole("link", { name: /^Earn on USDC/ })).toHaveAttribute("href", "/grow/explore");
  await page.getByRole("link", { name: "Explore Earn" }).click();
  await expect(page).toHaveURL(/\/grow\/explore$/);
  await expect(page.getByRole("heading", { name: "Explore Earn" })).toBeVisible();
});

test("explore: only Earn on USDC and Stake SOL, both live, no other protocols and nothing coming soon", async ({ page }) => {
  await page.goto("/grow/explore");
  const now = page.getByRole("region", { name: "Available in Splashz now" });
  // Jupiter Lend USDC uses the same 30-day average as the Grow tab (/api/earn), today's rate small under it.
  const usdc = now.getByRole("link", { name: /Earn on USDC/ });
  await expect(usdc).toHaveAttribute("href", "/grow/jupiter-lend-usdc");
  await expect(usdc.getByText("4.47%")).toBeVisible();
  await expect(usdc.getByText("Today 3.25%")).toBeVisible();
  await expect(usdc.getByText("Lower risk")).toBeVisible();
  // Stake SOL (D50) with the JupSOL pool's 30-day average from /api/stake.
  const sol = now.getByRole("link", { name: /Stake SOL/ });
  await expect(sol).toHaveAttribute("href", "/grow/stake");
  await expect(sol.getByText("5.14%")).toBeVisible();
  await expect(now.getByRole("link")).toHaveCount(2);

  // Cut in round 1 and still gone: compare-only vaults inside the live list,
  // their filters, and anything that says Coming soon.
  for (const gone of ["Ondo", "Jupiter Lend USDT", "Deposits coming soon", "Coming soon", "Show higher-risk vaults"]) {
    await expect(page.getByText(gone)).toHaveCount(0);
  }
  for (const gone of ["Kamino", "Save", "DeFiLlama"]) await expect(now.getByText(gone)).toHaveCount(0);
  // Another protocol may be priced, but only ever as a link off Splashz.
  for (const other of [/Kamino Lend/, /^Save Main Pool/]) {
    const row = page.getByRole("link", { name: other });
    await expect(row).toHaveAttribute("target", "_blank");
    await expect(row).not.toContainText("In Splashz");
  }
  await expect(page.getByRole("radiogroup", { name: "Filter vaults" })).toHaveCount(0);
  await expect(page.getByText(/Interest-based, not Shariah-compliant in our assessment\./)).toBeVisible();
  await expect(page.getByText(/variable/).first()).toBeVisible();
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

test("explore: with DeFiLlama down the live rows are untouched, because they come from elsewhere", async ({ page }) => {
  await fakeApi(page, { "/api/yields": YIELDS_DOWN });
  await page.goto("/grow/explore");
  await expect(page.getByRole("main").getByRole("status")).toHaveCount(0);
  const now = page.getByRole("region", { name: "Available in Splashz now" });
  // These two read /api/earn and /api/stake, so an outage at DeFiLlama leaves
  // them exactly as they were. (The comparison below does depend on it, and
  // says "no rate" per row - see the Earn more outage test.)
  await expect(now.getByText("4.47%")).toBeVisible();
  await expect(now.getByText("unavailable")).toHaveCount(0);
});

test("vault detail: Jupiter Lend USDC rate, average, risks; deposits off on devnet", async ({ page }) => {
  await signIn(page);
  await page.goto("/grow/explore");
  await page.getByRole("region", { name: "Available in Splashz now" }).getByRole("link", { name: /Earn on USDC/ }).click();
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

test("vault detail: the compare-only vaults cut in round 1 are 404s, not Coming soon pages", async ({ page }) => {
  for (const slug of ["kamino-rwa-usdc", "kamino-steakhouse-usdc", "kamino-maple-usdc", "ondo-usdy", "jupiter-lend-usdt"]) {
    const res = await page.goto(`/grow/${slug}`);
    expect(res?.status(), slug).toBe(404);
  }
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
  // Round 1: no Pay from Earn card (it isn't built; Me → What's next lists it).
  await expect(page.getByText("Pay from Earn")).toHaveCount(0);
  await expect(page.getByText("Coming soon")).toHaveCount(0);
  await expect(page.getByText(/NEXT_PUBLIC_PRIVY_APP_ID/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Explore Earn/ })).toHaveAttribute("href", "/grow/explore");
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

test("Funds: real tokenized bond funds, a link out for each, and no Shariah fund invented", async ({ page }) => {
  await page.goto("/grow/explore");
  await page.getByRole("link", { name: /Funds that hold bonds/ }).click();
  await expect(page).toHaveURL(/\/grow\/funds$/);

  // The screen says Splashz cannot buy these before it lists any of them.
  await expect(page.getByRole("main")).toContainText("Splashz can't buy these");

  // Four funds, each leaving to its issuer over https in a new tab. No row
  // is a button, because there is nothing here to press.
  const funds = page.getByRole("link", { name: /on .*'s own site$/ });
  await expect(funds).toHaveCount(4);
  for (const l of await funds.all()) {
    await expect(l).toHaveAttribute("href", /^https:\/\//);
    await expect(l).toHaveAttribute("target", "_blank");
  }
  await expect(page.getByRole("link", { name: /^USDY/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /^BUIDL/ })).toBeVisible();

  // The one anyone could buy is marked; the rest carry their real bar.
  // Exact: getByText is case-insensitive, and USDY's access line ends
  // "no minimum" too - only the chip should be counted.
  await expect(page.getByText("No minimum", { exact: true })).toHaveCount(1);
  await expect(page.getByRole("main")).toContainText("Qualified purchasers only · from $5m");

  // And the honest half: no Shariah fund is claimed, and with FUNDS_ENABLED
  // off nothing is labelled Soon.
  await expect(page.getByRole("main")).toContainText("There isn't one on Solana yet");
  await expect(page.getByRole("main")).toContainText("not Shariah-compliant in our assessment");
  await expect(page.getByText("Soon", { exact: true })).toHaveCount(0);

  // Nothing claims to be a Shariah fund of ours while the flag is off.
  await expect(page.getByRole("link", { name: /Shariah funds/ })).toHaveCount(0);
  await page.goto("/more");
  await expect(page.getByRole("link", { name: /Funds/ })).toHaveCount(0);
});

test("More: every section, live links only, nothing labelled Soon", async ({ page }) => {
  await page.goto("/more");
  await expect(page.getByRole("heading", { name: "More" })).toBeVisible();
  for (const [name, href] of [
    ["Add", "/add"],
    ["Send", "/send"],
    ["Receive", "/receive"],
    ["Recipients", "/recipients"],
    ["Assets", "/assets"],
    ["Cash out", "/cash-out"],
    ["Scan", "/scan"],
    ["Shops", "/shops"],
    ["Zeke", "/zeke"],
    ["Explore", "/grow/explore"],
    ["Markets", "/market"],
    ["Trade", "/trade"],
    ["Business", "/business"],
    ["Me", "/me"],
    ["Security", "/me/security"],
    ["Theme", "/me/theme"],
    ["Splashz Card", "/card"],
    // D53, built 15 Dec 2026: a real screen on SPLIT_ENABLED, not a "Soon" tile.
    ["Split bill", "/split"],
  ] as const) {
    await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
  }
  // Round 1: no "Soon" tiles at all. Swap, Bills, Verify once, Zeke's allowance and
  // Funds are gone; the Card tile has no badge.
  await expect(page.getByText("Soon")).toHaveCount(0);
  await expect(page.getByText("Coming soon")).toHaveCount(0);
  await expect(page.getByRole("group")).toHaveCount(0);
  for (const name of ["Deposit", "Swap", "Bills", "Funds", "Verify once", "Zeke's allowance"]) {
    await expect(page.getByRole("link", { name: new RegExp(`^${name}`) })).toHaveCount(0);
  }
  // 18 since Split bill joined them (D53).
  await expect(page.locator("[data-tile]")).toHaveCount(18);
  await page.getByRole("link", { name: "Explore", exact: true }).click();
  await expect(page).toHaveURL(/\/grow\/explore$/);
});

// /grow/how, added 12 Dec: the long answer to "what happens to my money".

test("How Earn works: the mechanism, the risks and no rate to go stale", async ({ page }) => {
  await signIn(page);
  await page.goto("/grow");
  const how = page.getByRole("link", { name: "How Earn works" });
  await expect(how).toHaveAttribute("href", "/grow/how");
  await how.click();
  await expect(page).toHaveURL(/\/grow\/how$/);

  // Where the money goes, in order.
  await expect(page.getByRole("heading", { name: "Where your money goes" })).toBeVisible();
  await expect(page.getByText("You deposit, from your own wallet")).toBeVisible();
  await expect(page.getByText("You withdraw whenever you want")).toBeVisible();

  // The risks are on the page itself, not behind a dialog.
  await expect(page.getByRole("heading", { name: "What you are taking on" })).toBeVisible();
  await expect(page.getByText(/Contracts have bugs/)).toBeVisible();
  await expect(page.getByText(/a withdrawal waits/)).toBeVisible();
  await expect(page.getByText(/variable/).first()).toBeVisible();

  // Shariah, stated as our reading rather than a ruling.
  await expect(page.getByText(/No Shariah authority has ruled on it/)).toBeVisible();
  await expect(page.getByText("Splashz offers no Shariah-compliant Earn option today", { exact: false })).toBeVisible();

  // Non-custodial, said plainly.
  await expect(page.getByRole("heading", { name: "Splashz never holds your money" })).toBeVisible();

  // No number that could go stale, and no placeholder where one was.
  await expect(page.getByText("–", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/%/)).toHaveCount(0);
  await expect(page.getByText("Coming soon")).toHaveCount(0);

  // The live rate has a home, and this page points at it.
  await expect(page.getByRole("link", { name: /See today/ })).toHaveAttribute("href", "/grow");
  await expect(page.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/grow");
});

test("How Earn works: every control clears 44 px and nothing scrolls sideways", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 693 });
  await signIn(page);
  await page.goto("/grow/how");
  await expect(page.getByRole("heading", { name: "Where your money goes" })).toBeVisible();
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("button, a[href]")]
      .filter((el) => (el as HTMLElement).offsetParent !== null)
      .filter((el) => (el as HTMLElement).offsetHeight < 44 || (el as HTMLElement).offsetWidth < 44)
      .map((el) => el.textContent?.trim().slice(0, 30) ?? "?"),
  );
  expect(small).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("Earn more: the same coin priced everywhere, and only Splashz's own rows move money", async ({ page }) => {
  await page.goto("/grow/explore");
  const section = page.getByRole("region", { name: "Could it earn more?" });
  await expect(section).toBeVisible();

  // USDC, best 30-day average first. Jupiter Lend is third in the fixture, so
  // the list has to be willing to put Splashz's own venue below the others.
  const usdc = page.getByRole("region", { name: "Your USDC" });
  await expect(usdc.getByRole("link")).toHaveCount(3);
  await expect(usdc).toContainText("Save");
  await expect(usdc).toContainText("4.79%");

  // Splashz's own row says so and opens the screen that moves the money.
  const ours = usdc.getByRole("link", { name: /Jupiter Lend/ });
  await expect(ours).toHaveAttribute("href", "/grow/jupiter-lend-usdc");
  await expect(ours).toContainText("In Splashz");

  // Everywhere else is a link out, said out loud, and never a fake button.
  const save = usdc.getByRole("link", { name: /^Save Main Pool, opens save\.finance/ });
  await expect(save).toHaveAttribute("href", "https://save.finance");
  await expect(save).toHaveAttribute("target", "_blank");
  await expect(save).toHaveAttribute("rel", /noopener/);
  await expect(save).not.toContainText("In Splashz");

  // The gap is stated as today's, at a variable rate - never as money owed.
  await expect(usdc).toContainText("Today Save (Main Pool) pays about 0.32% a year more than Jupiter Lend (Earn)");

  // SOL: four liquid-staking venues, JupSOL the one Splashz stakes through.
  const sol = page.getByRole("region", { name: "Your SOL" });
  await expect(sol.getByRole("link", { name: /Jupiter.*In Splashz/ })).toHaveAttribute("href", "/grow/stake");
  await expect(sol).toContainText("5.82%");

  // Rates: variable, with source and date. Nothing here is "Coming soon".
  await expect(section).toContainText("Rates are variable");
  await expect(section).toContainText("DeFiLlama");
  await expect(section).toContainText("Splashz can only move your money where a row says");
  await expect(section.getByText("Coming soon")).toHaveCount(0);
  // The Shariah label and "never holds your money" are the screen's, said
  // once in its footer rather than twice on one screen.
  await expect(page.getByText(/Interest-based, not Shariah-compliant in our assessment\./)).toHaveCount(1);
});

test("Earn more: with DeFiLlama down every row still shows, saying it has no rate", async ({ page }) => {
  await fakeApi(page, { "/api/yields": YIELDS_DOWN });
  await page.goto("/grow/explore");
  const usdc = page.getByRole("region", { name: "Your USDC" });
  // A missing rate is not a zero and not a hidden row: the comparison stays
  // the same length, and says plainly that the number is missing.
  await expect(usdc.getByText("no rate from DeFiLlama")).toHaveCount(3);
  await expect(usdc).toContainText("unavailable");
  await expect(page.getByText(/pays about .* more than/)).toHaveCount(0);
});
