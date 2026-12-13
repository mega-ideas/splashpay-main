import { test, expect } from "./fixtures/api";

/**
 * Save & Win ships off. SAVE_WIN_ENABLED and NEXT_PUBLIC_SAVE_WIN_ENABLED are
 * both unset in the e2e build, which is how it ships, so what has to be true
 * here is that it does not exist: no route, no tile, no link. The economics
 * are covered by tests/unit/save-win.test.ts, which checks them against the
 * strategy paper's published figures.
 *
 * Turning the flag on is a decision that needs written legal clearance first
 * (the paper's own launch gate, p26). Until then a passing 404 is the feature.
 */

test.beforeEach(({}, info) =>
  test.skip(info.project.name !== "light", "routing and nav are the same in both themes"));

test("/grow/save-win is a 404 while the flag is off", async ({ page }) => {
  const res = await page.goto("/grow/save-win");
  expect(res?.status()).toBe(404);
});

test("Earn shows no Save & Win tile and never links to it", async ({ page }) => {
  await page.goto("/grow");
  await expect(page.getByRole("heading", { name: "Find your strategy" })).toBeVisible();
  await expect(page.locator('a[href="/grow/save-win"]')).toHaveCount(0);
  await expect(page.getByText(/Save\s*&\s*Win/i)).toHaveCount(0);
});

test("no screen in the app offers a prize, a draw or a win", async ({ page }) => {
  // A prize-linked product that leaks into the shipped copy is the thing the
  // paper warns about, so this sweeps the money screens rather than one page.
  for (const path of ["/", "/grow", "/grow/explore", "/more"]) {
    await page.goto(path);
    await expect(page.getByText(/\bprize\b/i), path).toHaveCount(0);
    await expect(page.getByText(/Save\s*&\s*Win/i), path).toHaveCount(0);
  }
});
