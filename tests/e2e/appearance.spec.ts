import { test, expect } from "./fixtures/api";

// Records the theme the document had when HTML parsing finished, i.e. before
// React hydrated. If it's already right there, the page never flashes.
async function themeBeforeHydration(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      (window as unknown as Record<string, unknown>).__themeAtParse = document.documentElement.dataset.theme ?? null;
    });
  });
}

test("Light, Dark and System are saved per device with no flash on load", async ({ page }, info) => {
  // Five full page loads: give it room when the whole suite runs in parallel.
  test.slow();
  await themeBeforeHydration(page);
  await page.goto("/me/appearance");
  const group = page.getByRole("radiogroup", { name: "Theme" });
  await expect(group.getByRole("radio", { name: /^System/ })).toHaveAttribute("aria-checked", "true");

  const other = info.project.name === "light" ? "dark" : "light";
  await group.getByRole("radio", { name: new RegExp(`^${other}`, "i") }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", other);

  await page.reload();
  expect(await page.evaluate(() => (window as unknown as Record<string, unknown>).__themeAtParse)).toBe(other);
  await expect(group.getByRole("radio", { name: new RegExp(`^${other}`, "i") })).toHaveAttribute("aria-checked", "true");

  // Other screens keep it.
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", other);

  // Back to System: follows the phone again.
  await page.goto("/me/appearance");
  await group.getByRole("radio", { name: /^System/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", info.project.name);
});

test("Lighter glass is applied before paint after a reload", async ({ page }) => {
  await page.goto("/me/appearance");
  const toggle = page.getByRole("switch", { name: "Lighter glass" });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("html")).toHaveAttribute("data-blur", "low");

  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      (window as unknown as Record<string, unknown>).__blurAtParse = document.documentElement.dataset.blur ?? null;
    });
  });
  await page.reload();
  expect(await page.evaluate(() => (window as unknown as Record<string, unknown>).__blurAtParse)).toBe("low");

  await toggle.click();
  await expect(page.locator("html")).not.toHaveAttribute("data-blur", "low");
});

test("reduced motion shows everything at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const items = page.locator("[data-rise]");
  await expect(items.first()).toHaveCSS("opacity", "1");
  await expect(items.last()).toHaveCSS("opacity", "1");
});

test("reduced transparency gets solid surfaces", async ({ page }) => {
  await page.goto("/");
  const glass = page.locator(".glass").first();
  expect(await glass.evaluate((el) => getComputedStyle(el).backdropFilter)).toContain("blur");

  // Chromium-only media feature; Playwright has no option for it yet.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  await expect.poll(() => glass.evaluate((el) => getComputedStyle(el).backdropFilter)).toBe("none");
});
