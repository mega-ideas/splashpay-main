import { test, expect, signIn } from "./fixtures/api";

// Cash out sends to the user's own exchange account, so it only runs on
// mainnet. This devnet build shows the real screen with the button off;
// the mainnet path is covered by unit tests (cashout rules) and the RM5
// mainnet smoke test, not here.

test("devnet: the real screen, clearly switched off", async ({ page }) => {
  await signIn(page);
  await page.goto("/cash-out");
  await expect(page.getByText(/Mainnet only\. Hata and BLOX don't take devnet tokens/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Mainnet only" })).toBeDisabled();
});

test("routes: My Hata (cheapest) and My BLOX only; no bank route and no MoneyGram (round 1)", async ({ page }) => {
  await signIn(page);
  await page.goto("/cash-out");
  const routes = page.getByRole("radiogroup", { name: "Cash out route" });
  const hata = routes.getByRole("radio", { name: /My Hata/ });
  const blox = routes.getByRole("radio", { name: /My BLOX/ });
  await expect(hata).toHaveAttribute("aria-checked", "true");
  await expect(hata).toContainText("Cheapest");
  await expect(page.getByText(/You send to your own Hata account\..*First send is capped at RM 20\./)).toBeVisible();

  await blox.click();
  await expect(blox).toHaveAttribute("aria-checked", "true");
  await expect(hata).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText(/You send to your own BLOX account\. Then redeem MYRC for RM 1:1/)).toBeVisible();

  // Only routes that work are offered: no disabled bank row, nothing labelled Soon.
  await expect(routes.getByRole("radio")).toHaveCount(2);
  await expect(routes.locator('[aria-disabled="true"]')).toHaveCount(0);
  for (const gone of ["Straight to my bank", "MoneyGram", "Soon", "Coming soon"]) await expect(page.getByText(gone)).toHaveCount(0);
  await expect(page.locator("[data-moneygram-flag]")).toHaveCount(0);
});

test("Back goes to More", async ({ page }) => {
  await signIn(page);
  await page.goto("/cash-out");
  await expect(page.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/more");
});

test("the amount field keeps only digits and a point", async ({ page }) => {
  await signIn(page);
  await page.goto("/cash-out");
  const input = page.getByLabel("Amount");
  await expect(input).toHaveValue("20");
  await input.fill("");
  await input.pressSequentially("1a5.5x0");
  await expect(input).toHaveValue("15.50");
});

test("signed out: says sign-in isn't set up here", async ({ page }) => {
  await page.goto("/cash-out");
  await expect(page.getByRole("button", { name: "Sign-in isn't set up here" })).toBeDisabled();
});
