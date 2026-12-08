import { test, expect } from "./fixtures/api";

// Trade mode: the one-time experience question, Spot (left, Shariah screening)
// and Perpetual (right, not Shariah-compliant, a warning and a link out).

test("Trade asks once about futures experience, then remembers it", async ({ page }) => {
  await page.goto("/trade");
  await page.evaluate(() => {
    localStorage.setItem("e2e-ask-level", "1");
    localStorage.removeItem("splashz-trade-level:v1");
  });
  await page.reload();
  const ask = page.getByRole("dialog", { name: "Your trading experience" });
  await expect(ask).toBeVisible();
  await ask.getByRole("radio", { name: /I'm new to futures/ }).click();
  await expect(ask).toBeHidden();
  await expect(page.getByText("New to futures")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("dialog", { name: "Your trading experience" })).toHaveCount(0);

  // New traders see a nudge to start with spot on the Perpetual page.
  await page.goto("/trade/perps");
  await expect(page.getByText(/You said you're new to futures/)).toBeVisible();
});

test("Trade Home: Spot on the left with Shariah screening, Perpetual on the right, not Shariah-compliant", async ({ page }) => {
  await page.goto("/trade");
  const spot = page.getByRole("link", { name: /^Spot/ });
  const perps = page.getByRole("link", { name: /^Perpetual/ });
  await expect(spot).toContainText("Shariah screening");
  await expect(perps).toContainText("Not Shariah-compliant");
  await perps.click();
  await expect(page).toHaveURL(/\/trade\/perps$/);
  await expect(page.getByRole("navigation", { name: "Spot or perpetual" }).getByRole("link", { name: /Perpetual/ })).toHaveAttribute("aria-current", "page");
});

test("Perpetual: the warning is always shown, Long opens the risk sheet and links out to Jupiter Perps", async ({ page }) => {
  await page.goto("/trade/perps");
  await expect(page.getByRole("heading", { name: /Not Shariah-compliant · trade at your own risk/ })).toBeVisible();
  await expect(page.getByText(/never with your savings/).first()).toBeVisible();
  await expect(page.getByRole("radio", { name: /SOL-PERP/ })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Long" }).click();
  const s = page.getByRole("dialog", { name: "You're leaving Splashz" });
  await expect(s).toBeVisible();
  await expect(s.getByRole("button", { name: "Continue" })).toBeDisabled();
  await s.getByRole("checkbox", { name: /I understand how perpetual futures work/ }).check();
  await expect(s.getByRole("link", { name: "Continue" })).toHaveAttribute("href", "https://jup.ag/perps");
});

test("Collectibles say Coming soon and sell nothing", async ({ page }) => {
  await page.goto("/trade/collectibles");
  await expect(page.getByText("Coming soon", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /buy/i })).toHaveCount(0);
});

test("Home widgets: Edit widgets hides one and keeps the choice", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Discover" })).toBeVisible();
  await page.getByRole("button", { name: "Edit widgets" }).click();
  const s = page.getByRole("dialog", { name: "Edit widgets" });
  await s.getByRole("switch", { name: "Show Discover" }).click();
  await s.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("heading", { name: "Discover" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Discover" })).toHaveCount(0);
  await expect(page.getByText("P2P market")).toHaveCount(0);
});
