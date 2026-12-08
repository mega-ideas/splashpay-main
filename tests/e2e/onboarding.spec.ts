import { test, expect } from "./fixtures/api";

// Welcome (onboarding): what Splashz is, then "Get started" or "Look around
// first". Here sign-in isn't set up (no Privy app id in E2E), so Home shows no
// gate and /welcome says sign-in is unavailable.

test("welcome: three honest points, look around goes home", async ({ page }) => {
  await page.goto("/welcome");
  const dialog = page.getByRole("dialog", { name: "Your money, in your own wallet." });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Scan the table, order, pay")).toBeVisible();
  await expect(dialog.getByText("Digital dollars and ringgit")).toBeVisible();
  await expect(dialog.getByText("See what you earn each day")).toBeVisible();
  await expect(dialog.getByText(/Splashz never holds your money/)).toBeVisible();
  await expect(dialog.getByText("Sign-in is unavailable right now.")).toBeVisible();
  await expect(dialog.locator("input")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Look around first" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("dialog", { name: "Your money, in your own wallet." })).toHaveCount(0);
});

test("home has no welcome gate when sign-in isn't set up, and table links never do", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("dialog", { name: "Your money, in your own wallet." })).toHaveCount(0);
  await expect(page.getByRole("status", { name: "Loading Splashz" })).toHaveCount(0);
  await page.goto("/m/kopi-corner/t/7");
  await expect(page.getByRole("dialog", { name: "Your money, in your own wallet." })).toHaveCount(0);
});
