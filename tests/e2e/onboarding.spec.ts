import { test, expect } from "./fixtures/api";

// Welcome (onboarding): what Splashz is, then "Get started" or "Look around
// first". Here sign-in isn't set up (no Privy app id in E2E), so Home shows no
// gate and /welcome says sign-in is unavailable.

test("welcome: the pitch, the promise, and exploring goes home", async ({ page }) => {
  await page.goto("/welcome");
  const dialog = page.getByRole("dialog", { name: "Welcome to Splashz." });
  await expect(dialog).toBeVisible();
  // The panel carries the pitch at every width since 14 Dec; the three
  // feature cards it replaced are gone.
  // Both panels carry the eyebrow - the aside is display:none at this width,
  // not absent - so this asks for the one actually on screen.
  await expect(dialog.getByText("A wallet for real life").locator("visible=true")).toBeVisible();
  await expect(dialog.getByText("Your wallet. Your control.")).toBeVisible();
  await expect(dialog).toContainText("Splashz never holds your money");
  await expect(dialog.getByText("Sign-in is unavailable right now.")).toBeVisible();
  await expect(dialog.locator("input")).toHaveCount(0);
  await dialog.getByRole("button", { name: /^Explore without an account/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("dialog", { name: "Welcome to Splashz." })).toHaveCount(0);
});

test("home has no welcome gate when sign-in isn't set up, and table links never do", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("dialog", { name: "Welcome to Splashz." })).toHaveCount(0);
  await expect(page.getByRole("status", { name: "Loading Splashz" })).toHaveCount(0);
  await page.goto("/m/kopi-corner/t/7");
  await expect(page.getByRole("dialog", { name: "Welcome to Splashz." })).toHaveCount(0);
});
