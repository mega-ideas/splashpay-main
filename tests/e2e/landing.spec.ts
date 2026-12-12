import { test, expect } from "@playwright/test";

// The landing page (/landing) is a static file built from design/preview by
// pnpm landing:build. The live source is splashz-blueprint.src.html, drawing
// its art from /splashz/blueprint — the Blueprint illustration set built by
// design/blueprint/build-assets.cjs. Every app link goes to the sign-in
// screen at /welcome.

test("landing: the app links reach sign-in, the art loads, nothing is a stale preview", async ({ page, request }) => {
  const missing: string[] = [];
  page.on("response", (r) => {
    if (r.status() >= 400 && new URL(r.url()).origin === new URL(page.url() || "http://localhost").origin) {
      missing.push(`${r.status()} ${r.url()}`);
    }
  });
  await page.goto("/landing");
  await expect(page).toHaveTitle(/Splashz/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Your money\.\s*Your moves\./);

  const openApp = page.locator('a[href="/welcome"]');
  expect(await openApp.count()).toBeGreaterThanOrEqual(3);
  await expect(page.locator('a[href*="wallet.splashz.xyz"]')).toHaveCount(0);
  await expect(page.getByText("Design preview", { exact: false })).toHaveCount(0);

  // A relative "blueprint/..." would resolve against /landing and 404, so
  // every image has to be an absolute path or a data URI.
  const srcs = await page.locator("img[src]").evaluateAll((els) => els.map((e) => e.getAttribute("src") ?? ""));
  expect(srcs.length).toBeGreaterThan(10);
  for (const s of srcs) expect(s.startsWith("data:") || s.startsWith("/splashz/blueprint/")).toBe(true);
  const art = await request.get("/splashz/blueprint/hero.webp");
  expect(art.status()).toBe(200);

  // Nothing on a public page may overstate what Earn is or what the funds are.
  await expect(page.getByText("Splashz never holds your money.")).toBeVisible();
  await expect(page.getByText("not Shariah-compliant in our assessment", { exact: false })).toBeVisible();
  await expect(page.getByText("Shariah compliant", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Pay a supplier", { exact: false })).toHaveCount(0);
  await expect(page.locator('a[href^="https://apps.apple.com"], a[href^="https://play.google.com"]')).toHaveCount(0);
  expect(missing).toEqual([]);
});

test("landing: the theme previews switch, and reduced motion keeps every illustration still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/landing");

  const themes = page.locator("[data-theme]");
  await expect(themes).toHaveCount(4);
  await expect(themes.first()).toHaveAttribute("aria-pressed", "true");
  await page.locator('[data-theme="playground"]').click();
  await expect(page.locator('[data-theme="playground"]')).toHaveAttribute("aria-pressed", "true");
  await expect(themes.first()).toHaveAttribute("aria-pressed", "false");

  await page.locator('[data-mode="dark"]').click();
  await expect(page.locator(".themes")).toHaveClass(/dark/);

  // Under reduced motion no GIF is ever swapped in, even on hover.
  const moving = page.locator("[data-motion]").first();
  await moving.hover();
  await page.waitForTimeout(300);
  const srcs = await page.locator("[data-motion]").evaluateAll((els) => els.map((e) => e.getAttribute("src") ?? ""));
  for (const s of srcs) expect(s.endsWith(".gif")).toBe(false);
});

test("landing: the sign-in screen itself (new and returning people alike)", async ({ page }) => {
  await page.goto("/welcome");
  await expect(page.getByRole("dialog", { name: "Your money, in your own wallet." })).toBeVisible();
});
