import { test, expect } from "@playwright/test";

// The landing page (/landing) is a static file built from design/preview by
// pnpm landing:build. "Open app" leads to the sign-in screen at /welcome, and
// the art is served from under /landing so the links work at this address.

test("landing: Open app goes to the sign-in screen, art loads, no stale preview wording", async ({ page, request }) => {
  const missing: string[] = [];
  page.on("response", (r) => {
    if (r.url().includes("/landing/") && r.status() >= 400) missing.push(`${r.status()} ${r.url()}`);
  });
  await page.goto("/landing");
  await expect(page).toHaveTitle(/Splashz/);
  await expect(page.getByRole("heading", { level: 1, name: "Splashz" })).toBeAttached();

  const openApp = page.locator('a[href="/welcome"]');
  expect(await openApp.count()).toBeGreaterThanOrEqual(3);
  await expect(page.locator('a[href*="wallet.splashz.xyz"]')).toHaveCount(0);
  await expect(page.getByText("Design preview", { exact: false })).toHaveCount(0);

  // Relative "art/..." would resolve to /art/... from /landing: every image must be absolute.
  const srcs = await page.locator("img[src]").evaluateAll((els) => els.map((e) => e.getAttribute("src") ?? ""));
  for (const s of srcs) expect(s.startsWith("data:") || s.startsWith("/landing/art/")).toBe(true);
  const art = await request.get("/landing/art/zeke-peek.webp");
  expect(art.status()).toBe(200);
  expect(missing).toEqual([]);

  // The sign-in screen itself (new and returning people alike).
  await page.goto("/welcome");
  await expect(page.getByRole("dialog", { name: "Your money, in your own wallet." })).toBeVisible();
});
