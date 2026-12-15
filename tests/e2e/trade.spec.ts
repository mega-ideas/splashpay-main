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
  // The screen is called Market now, and Spot/Perpetual never sat on it.
  await expect(page.getByRole("heading", { name: "Market", exact: true })).toBeVisible();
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
  // The bar stopped switching between a Pay set and a Trade set when it was
  // matched to the approved canvas (15 Dec 2026): it is one nav of five flat
  // tabs now, which is what D48 asked for in the first place. So the tabs are
  // checked on the bar that exists rather than on a Trade-mode one that does
  // not. What this test is really here for is unchanged - with the flags off,
  // neither Collect nor Perpetual has a way in.
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav).toBeVisible();
  await expect(nav.getByRole("link", { name: "Collect" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: /Perpetual/ })).toHaveCount(0);
});

test("Home widgets: Edit widgets shows one and keeps the choice; there is no P2P widget", async ({ page }) => {
  await page.goto("/");
  // Home starts with only Earn on (15 Dec 2026), so Explore is off until
  // someone asks for it. What this test guards is unchanged: the switch takes
  // effect and the choice survives a reload. It now reads in the direction a
  // new device actually goes - off, then on - instead of on, then off.
  await expect(page.getByRole("heading", { name: "Explore" })).toHaveCount(0);
  await page.getByRole("button", { name: "Edit widgets" }).click();
  const s = page.getByRole("dialog", { name: "Edit widgets" });
  await expect(s.getByRole("switch", { name: /P2P/ })).toHaveCount(0);
  await expect(s.getByText("Coming soon")).toHaveCount(0);
  await s.getByRole("switch", { name: "Show Explore" }).click();
  await s.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("heading", { name: "Explore" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Explore" })).toBeVisible();
  await expect(page.getByText("P2P market")).toHaveCount(0);
});
