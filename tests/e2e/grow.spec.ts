import type { Locator } from "@playwright/test";
import { test, expect, signIn, fakeApi, defaults } from "./fixtures/api";
import { amount, sheet } from "./fixtures/ui";

const EARN_SHARIAH = "Interest-based, not Shariah-compliant in our assessment";

/** The rendered font size of an element, in CSS px. */
const fontPx = (l: Locator) => l.evaluate((el) => Number(getComputedStyle(el).fontSize.replace("px", "")));

test("live rate and 30-day average, risk copy, deposits off on devnet", async ({ page }) => {
  await signIn(page);
  let asked = "";
  await fakeApi(page, {
    "/api/earn": async (route) => {
      asked = new URL(route.request().url()).search;
      await route.fulfill({ json: defaults["/api/earn"] });
    },
  });
  await page.goto("/grow");
  await expect(page.getByRole("heading", { name: "Earn", exact: true })).toBeVisible();
  // Mainnet only is a small chip; the reason sits under the buttons.
  await expect(page.getByText("Mainnet only · live rates")).toBeVisible();
  await expect(page.getByText("Earn works on mainnet only", { exact: true })).toBeVisible();
  // Round 1: before a deposit the hero is a plain ask with a one-day example (RM 1,000 at the
  // 30-day average of 4.47%: 100000 × 447 / 3,650,000 sen = 12.24, rounded down to RM 0.12).
  const title = page.getByText("Put your USDC to work", { exact: true });
  await expect(title).toBeVisible();
  await expect(page.getByText("RM 1,000 would earn about RM 0.12 a day at today's rate")).toBeVisible();
  // One small rate line, and the percentage is never the largest text on the hero.
  const rateLine = page.getByText(/^4\.47% a year · 30-day average · variable · Jupiter Lend/);
  await expect(rateLine).toBeVisible();
  expect(await fontPx(rateLine)).toBeLessThan(await fontPx(title));
  await expect(page.locator('[aria-label="4.47%"]')).toHaveCount(0);
  const jl = page.getByRole("link", { name: /Jupiter Lend USDC/ });
  await expect(jl.getByText("4.47%")).toBeVisible();
  await expect(jl.getByText("Today 3.25%")).toBeVisible();
  await expect(page.getByText(/About RM .* a year on RM 1,000/)).toHaveCount(0);
  await expect(page.getByText("In your own wallet · you sign every move · withdraw any time")).toBeVisible();
  await expect(page.getByText(/^Interest-based, not Shariah-compliant in our assessment\..*Splashz never holds your money\..*DeFiLlama\.$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Add USDC" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Withdraw" })).toBeDisabled();
  expect(asked).toContain("owner=");

  // Round 1: nothing on Earn says Coming soon. Pay from Earn and Shariah funds are gone;
  // Discover has Earn on USDC and Stake SOL (D50), both live.
  await expect(page.getByText("Pay from Earn")).toHaveCount(0);
  await expect(page.getByText("Shariah funds")).toHaveCount(0);
  await expect(page.getByText("Coming soon")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Earn on USDC/ })).toContainText("4.47% a year · 30-day avg · Jupiter Lend");
  await expect(page.getByText("Read the risks before you put any money in. Your money stays in your wallet.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Explore Earn" })).toHaveAttribute("href", "/grow/explore");
  await expect(page.getByText("Deposits coming soon")).toHaveCount(0);
  await expect(page.getByText("More vaults")).toHaveCount(0);
  // No position: no "Your Earn" balance, no "Your vaults", no invented history.
  await expect(page.getByText("Your Earn", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Earn balance")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Your vaults" })).toHaveCount(0);
  await expect(page.getByText(/yesterday/)).toHaveCount(0);
});

test("with money in Earn: Your Earn leads with the balance in RM and US$, earned today, and Your vaults", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, {
    "/api/earn": { ...defaults["/api/earn"], available: true, reason: null, position: { sharesBase: "195000000", underlyingBase: "200000000" }, earnedBase: "2500000" },
  });
  await page.goto("/grow");
  await expect(page.getByText("Your Earn", { exact: true })).toBeVisible();
  const balance = amount(page, "RM 838.00");
  await expect(balance).toBeVisible();
  await expect(page.getByText("≈ US$ 200.00")).toBeVisible();
  // Under the balance: earned today in ringgit (an estimate at today's rate), then what the API reports.
  await expect(page.getByText(/^Earned today \+RM \d+\.\d{2}$/)).toBeVisible();
  await expect(page.getByText(/^\+RM [\d.]+ earned so far$/)).toBeVisible();
  const rateLine = page.getByText(/^4\.47% a year · 30-day average · variable · Jupiter Lend/);
  await expect(rateLine).toBeVisible();
  expect(await fontPx(balance)).toBe(52);
  expect(await fontPx(rateLine)).toBeLessThan(52);
  await expect(page.getByText(EARN_SHARIAH, { exact: true })).toBeVisible();
  await expect(page.getByText(/yesterday/)).toHaveCount(0);
  const yours = page.getByRole("region", { name: "Your vaults" });
  const row = yours.getByRole("link", { name: /Jupiter Lend USDC/ });
  await expect(row).toHaveAttribute("href", "/grow/earn");
  await expect(row.getByText("200.00 USDC")).toBeVisible();
  await expect(row.getByText("3.25%")).toBeVisible();
  await expect(row.getByText("now", { exact: true })).toBeVisible();

  // Daily earnings: estimates at today's rate, first visit has nothing "since" yet.
  const daily = page.getByRole("region", { name: "Earned today, so far" });
  await expect(daily.getByText(/^\+0\.\d{6}$/)).toBeVisible();
  await expect(daily.getByText("Welcome back tomorrow")).toBeVisible();
  await expect(daily.getByText(/Estimates at today's variable rate/)).toBeVisible();
});

test("daily earnings: since your last visit counts only money that stayed in Earn", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, {
    "/api/earn": { ...defaults["/api/earn"], available: true, reason: null, position: { sharesBase: "195000000", underlyingBase: "200000000" }, earnedBase: "2500000" },
  });
  // A visit a day ago with 100 USDC in Earn: 100 × 3.25% / 365 ≈ 0.0089 USDC since.
  await page.addInitScript((at) => localStorage.setItem("splashz-earn-seen:v1", JSON.stringify({ at, positionBase: "100000000" })), Date.now() - 86_400_000);
  await page.goto("/grow");
  const daily = page.getByRole("region", { name: "Earned today, so far" });
  await expect(daily.getByText("+0.0089 USDC")).toBeVisible();
});

test("?deposit=all opens Add with all the wallet's USDC filled in", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/earn": { ...defaults["/api/earn"], available: true, reason: null } });
  await page.goto("/grow?deposit=all");
  const s = sheet(page, "Add USDC to Earn");
  await expect(s).toBeVisible();
  await expect(s.getByText("You have 25.00 USDC in your wallet. All of it is filled in.")).toBeVisible();
  await expect(s.getByRole("textbox", { name: "USDC amount" })).toHaveValue("25.000000");
  await expect(s.getByRole("button", { name: "Review" })).toBeEnabled();
});

test("?deposit=all on devnet doesn't open a sheet it can't use", async ({ page }) => {
  await signIn(page);
  await page.goto("/grow?deposit=all");
  await expect(page.getByText("Earn works on mainnet only", { exact: true })).toBeVisible();
  await expect(sheet(page, "Add USDC to Earn")).toHaveCount(0);
});

test("About Earn explains the risk and closes with Escape", async ({ page }) => {
  await page.goto("/grow");
  await page.getByRole("button", { name: "About Earn" }).click();
  const s = sheet(page, "About Earn");
  await expect(s).toBeVisible();
  await expect(s.getByText(/Interest-based, not Shariah-compliant in our assessment\./)).toBeVisible();
  // Round 1: no promise of Shariah funds; it says plainly there's no Shariah-compliant Earn option today.
  await expect(s.getByText("Splashz offers no Shariah-compliant Earn option today.")).toBeVisible();
  await expect(s.getByText(/coming soon/i)).toHaveCount(0);
  await expect(s.getByText(/Contracts can fail/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(s).toBeHidden();
  await expect(page.getByRole("button", { name: "About Earn" })).toBeFocused();
});

test("when the rate source is down, it says so instead of showing a number", async ({ page }) => {
  await fakeApi(page, { "/api/earn": (route) => route.fulfill({ status: 503, json: { error: "Jupiter Lend is unavailable right now." } }) });
  await page.goto("/grow");
  await expect(page.getByText("Rate unavailable")).toBeVisible();
  await expect(page.getByText("3.25%")).toHaveCount(0);
  await expect(page.getByText("–", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add USDC" })).toBeDisabled();
  await expect(page.getByText("Earn is paused while the rate is unavailable")).toBeVisible();

  // Retry asks again; once Jupiter answers, the rate shows.
  await fakeApi(page, { "/api/earn": defaults["/api/earn"] });
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText(/^4\.47% a year · 30-day average · variable · Jupiter Lend/)).toBeVisible();
  await expect(page.getByText("Rate unavailable")).toHaveCount(0);
});
