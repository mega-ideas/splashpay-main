import { test, expect } from "./fixtures/api";

// Trade mode after round 1 (11 Dec 2026): Spot only. Perpetuals and
// Collectibles sit behind PERPS_ENABLED and COLLECT_ENABLED, both off in the
// e2e build, so their routes are 404s and nothing on screen points at them.

test("Trade Home: Spot only, no Perpetual card, no experience question, no Collectibles door", async ({ page }) => {
  await page.goto("/trade");
  await expect(page.getByRole("heading", { name: "Trade", exact: true })).toBeVisible();
  const spot = page.getByRole("link", { name: /^Spot/ });
  await expect(spot).toContainText("Shariah screening");
  await expect(spot).toHaveAttribute("href", "/market");
  await expect(page.getByRole("link", { name: /^Perpetual/ })).toHaveCount(0);
  await expect(page.getByText("Not Shariah-compliant")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Collectibles/ })).toHaveCount(0);
  await expect(page.getByText("Coming soon")).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("link", { name: /^Earn/ })).toHaveAttribute("href", "/grow");

  // The one-time futures question only runs with perps on.
  await page.evaluate(() => {
    localStorage.setItem("e2e-ask-level", "1");
    localStorage.removeItem("splashz-trade-level:v1");
  });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Trade", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Your trading experience" })).toHaveCount(0);
  await expect(page.getByText("New to futures")).toHaveCount(0);
});

test("Market: no Spot/Perpetual switch and no futures question while perps are off", async ({ page }) => {
  await page.goto("/market");
  await expect(page.getByRole("heading", { name: "Trade", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Spot or perpetual" })).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Your trading experience" })).toHaveCount(0);
});

test("Perpetual and Collectibles are 404s, and the Trade nav has no Collect tab", async ({ page }) => {
  expect((await page.goto("/trade/perps"))?.status()).toBe(404);
  // The market-data route goes with the screen: with perps off there is no
  // route to read Jupiter's open interest from either.
  expect((await page.request.get("/api/perps?vs=usd")).status()).toBe(404);
  expect((await page.goto("/trade/collectibles"))?.status()).toBe(404);
  await page.goto("/trade");
  const nav = page.getByRole("navigation", { name: "Trade" });
  await expect(nav.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Collect" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: /Perpetual/ })).toHaveCount(0);
});

test("Home widgets: Edit widgets hides one and keeps the choice; there is no P2P widget", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Explore" })).toBeVisible();
  await page.getByRole("button", { name: "Edit widgets" }).click();
  const s = page.getByRole("dialog", { name: "Edit widgets" });
  await expect(s.getByRole("switch", { name: /P2P/ })).toHaveCount(0);
  await expect(s.getByText("Coming soon")).toHaveCount(0);
  await s.getByRole("switch", { name: "Show Explore" }).click();
  await s.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("heading", { name: "Explore" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Explore" })).toHaveCount(0);
  await expect(page.getByText("P2P market")).toHaveCount(0);
});
