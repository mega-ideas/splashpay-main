import { test, expect, signIn, fakeApi, json } from "./fixtures/api";
import { amount, sheet } from "./fixtures/ui";

/**
 * What money the app counts in (Part 1, 16 Dec 2026).
 *
 * The balance never changes here - it is RM 104.75 of USDC in every one of
 * these tests. What changes is the lens. So each test asserts two things at
 * once: that the number is converted correctly, and that the app is honest
 * when it cannot convert at all.
 */

/** Pick a currency through the chip on Home, the way a user would. */
async function pickOnHome(page: import("@playwright/test").Page, code: string) {
  await page.getByRole("button", { name: /^Show amounts in/ }).click();
  const s = sheet(page, "Show amounts in");
  await expect(s).toBeVisible();
  await s.getByRole("radio", { name: new RegExp(`^${code}\\b`) }).click();
  await expect(s).toBeHidden();
}

test("the balance arrives in the browser's own currency, nobody having chosen one", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, {});
  await page.goto("/");
  // The suite runs as en-MY, so a Malaysian browser opens in ringgit without
  // anyone picking it. That is the whole point of reading the locale: the
  // same build opens in pesos in Manila.
  await expect(amount(page, "RM 104.75")).toBeVisible();
  await expect(page.getByRole("button", { name: "Show amounts in - MYR" })).toBeVisible();
});

test.describe("a browser somewhere else", () => {
  test.use({ locale: "en-US" });

  test("gets its own currency from the very same build", async ({ page }) => {
    await signIn(page);
    await fakeApi(page, {});
    await page.goto("/");
    // RM 104.75 at 4.19 to the dollar. Nothing was configured or deployed
    // differently: only the browser's region changed.
    await expect(amount(page, "US$ 25.00")).toBeVisible();
  });
});

test("picking rupiah converts the balance and drops the decimals", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, {});
  await page.goto("/");
  await pickOnHome(page, "IDR");
  // US$ 25.00 at Rp 16,000 to the dollar. Rupiah is written without decimals,
  // so "Rp 400,000.00" here would be the bug this asserts against.
  await expect(amount(page, "Rp 400,000")).toBeVisible();
  await expect(page.getByText("Rp 400,000.00")).toHaveCount(0);
});

test("the ringgit a Malaysian shop bills is still on the screen underneath", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, {});
  await page.goto("/");
  await pickOnHome(page, "SGD");
  await expect(amount(page, "S$ 32.50")).toBeVisible();
  // The café's own currency stays visible: the bill will be in ringgit.
  await expect(page.getByText(/≈ RM 104\.75/)).toBeVisible();
});

test("the choice follows you from Home to Assets", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, {});
  await page.goto("/");
  await pickOnHome(page, "EUR");
  await page.goto("/assets");
  // One store, both screens: Assets must not still be in dollars.
  await expect(amount(page, "€ 23.00")).toBeVisible();
});

test("ringgit needs no rate at all, because the ledger is already ringgit", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/fx": (route) => route.fulfill({ status: 503, body: "no" }) });
  await page.goto("/");
  await pickOnHome(page, "MYR");
  await expect(amount(page, "RM 104.75")).toBeVisible();
});

test("a currency with no rate says so instead of showing a made-up number", async ({ page }) => {
  await signIn(page);
  // The table arrives, but without Thai baht in it.
  await fakeApi(page, {
    "/api/fx": (route) =>
      json(route, { perUsdc: { USD: "100000000", MYR: "419000000" }, asOf: new Date().toISOString(), stale: false, source: "CoinGecko" }),
  });
  await page.goto("/");
  await pickOnHome(page, "THB");
  await expect(page.getByText("No THB rate from CoinGecko right now.")).toBeVisible();
  // And no baht figure anywhere: an unconvertible balance shows no number.
  await expect(page.locator('[role="text"][aria-label*="\u0E3F"]')).toHaveCount(0);
});

test("Me lists every currency and says which one is on", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, {});
  await page.goto("/me/currency");
  const group = page.getByRole("radiogroup", { name: "Show amounts in" });
  await expect(group.getByRole("radio")).toHaveCount(12);
  // en-MY, so ringgit is already the one on, with nobody having picked it.
  await expect(group.getByRole("radio", { name: /^MYR/ })).toBeChecked();
  await group.getByRole("radio", { name: /^PHP/ }).click();
  await expect(group.getByRole("radio", { name: /^PHP/ })).toBeChecked();
  await expect(page.getByText("Showing Philippine peso")).toBeVisible();
});

test("the picker says plainly that it does not move anyone's money", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, {});
  await page.goto("/me/currency");
  await expect(page.getByText(/Your balance is unchanged/)).toBeVisible();
  await expect(page.getByText(/Rates by CoinGecko/).first()).toBeVisible();
});
