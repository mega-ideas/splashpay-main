import { test, expect } from "@playwright/test";

// The landing page (/landing) is a static file built from design/preview by
// pnpm landing:build. The live source is splashz-blueprint.src.html, drawing
// its art from /splashz/blueprint — the Blueprint illustration set built by
// design/blueprint/build-assets.cjs. Every app link goes to the sign-in
// screen at /sign-in.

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

  // "Open Splashz" goes to the sign-in screen. A production build names the
  // app's own host outright (LANDING_APP_URL), because the landing answers on
  // the marketing host and a session started on the wrong origin does not
  // follow the visitor across; a local build leaves the link relative. Either
  // way it ends at /sign-in, which is what this asserts.
  const openApp = page.locator('a[href$="/sign-in"]');
  expect(await openApp.count()).toBeGreaterThanOrEqual(3);
  // The host has to be one that exists. An earlier draft of this page shipped
  // links to splashz.xyz, which was never registered.
  await expect(page.locator('a[href*="splashz.xyz"]')).toHaveCount(0);
  await expect(page.getByText("Design preview", { exact: false })).toHaveCount(0);

  // A relative "blueprint/..." would resolve against /landing and 404, so
  // every image has to be an absolute path or a data URI. The root is
  // /splashz, not /splashz/blueprint: the hero is its own asset, kept out of
  // the generated Blueprint folder so a rebuild of that set cannot touch it.
  const srcs = await page.locator("img[src]").evaluateAll((els) => els.map((e) => e.getAttribute("src") ?? ""));
  expect(srcs.length).toBeGreaterThan(10);
  for (const s of srcs) expect(s.startsWith("data:") || s.startsWith("/splashz/")).toBe(true);
  // The hero the page actually draws, not just some file in the set.
  const art = await request.get("/splashz/hero-wallet.webp");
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
  await page.goto("/sign-in");
  await expect(page.getByRole("dialog", { name: "Sign in to Splashz." })).toBeVisible();
});

// Earn & Invest: each card opens itself again, larger, with the description
// that would not fit on the card. The copy is the point of the panel, so the
// test reads it - a panel that opens empty would still 'work'.
test("landing: an Earn & Invest card opens a panel carrying its own warning", async ({ page }) => {
  await page.goto("/landing");
  const panel = page.locator("#invest-detail");
  await expect(panel).toBeHidden();

  // What each card must say once opened. Screened funds and the ETF are not
  // built; Earn is lending; Bitcoin is held in the user's own wallet.
  const cards = [
    { name: "Earn", flag: "Live", says: "not Shariah-compliant in our assessment" },
    { name: "Screened funds", flag: "Coming soon", says: "no ruling has been issued" },
    { name: "ETF", flag: "Coming soon", says: "nothing can be bought" },
    { name: "Bitcoin", flag: "Live", says: "never holds it and never takes custody" },
  ];

  for (const card of cards) {
    await page.locator("#invest .tile", { hasText: card.name }).click();
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("heading", { name: card.name })).toBeVisible();
    await expect(panel.locator(".flag")).toHaveText(card.flag);
    await expect(panel.locator("p")).toContainText(card.says);
    // The art comes from the card, so an empty panel cannot pass.
    await expect(panel.locator("img")).toHaveAttribute("src", /^\/splashz\/blueprint\/.+\.webp$/);
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  }

  // Nothing in the section promises a product that does not exist.
  await expect(page.locator("#invest")).not.toContainText("Shariah compliant");
});

// The app follows the screen it is opened on. Below 1024px it is the phone
// layout it has always been: floating bottom nav, and Welcome stacked under
// its stage. From 1024px up the side rail replaces the bottom nav and Welcome
// splits into a brand panel plus a sign-in column. Both navigations stay in
// the DOM and CSS picks one, so no destination can exist on a laptop and go
// missing on a phone - that is what the link comparison below checks.
test("the shell follows the viewport: side rail and split welcome on a wide screen", async ({ page }) => {
  // --- phone ---
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/grow");
  await expect(page.locator(".bottom-nav")).toBeVisible();
  await expect(page.locator(".side-rail")).toBeHidden();
  const phoneNav = await page.locator(".bottom-nav a").evaluateAll((a) => a.map((e) => e.getAttribute("href")).sort());

  // --- desktop ---
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator(".side-rail")).toBeVisible();
  await expect(page.locator(".bottom-nav")).toBeHidden();
  // The rail marks where you are, so it is navigation and not a list of links.
  await expect(page.locator('.side-rail a[aria-current="page"]')).toHaveText("Earn");
  const railNav = await page.locator(".side-rail a").evaluateAll((a) => a.map((e) => e.getAttribute("href")).sort());
  // The rail may add Markets-section entries the phone reaches elsewhere, but
  // it must never drop one the bottom nav offers.
  for (const href of phoneNav) expect(railNav).toContain(href);

  // --- Welcome splits, and keeps every way in ---
  await page.goto("/sign-in");
  const panel = page.locator("aside");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Your money.");
  await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
  // The sign-in buttons themselves are Privy's and this build has no Privy
  // app id (playwright.config serverEnv), so exploring without an account is
  // the one way in that is always here. What this test is for is the split: the panel
  // must never push the sign-in column off the screen.
  await expect(page.getByRole("button", { name: /^Explore without an account/ })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  // The panel is decoration for a wide screen; on a phone it must not take space.
  await expect(panel).toBeHidden();
  await expect(page.getByRole("button", { name: /^Explore without an account/ })).toBeVisible();
  expect(await page.evaluate(() => document.body.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});
