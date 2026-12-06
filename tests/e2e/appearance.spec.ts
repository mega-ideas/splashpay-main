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

test("reduced motion shows everything at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const items = page.locator("[data-rise]");
  await expect(items.first()).toHaveCSS("opacity", "1");
  await expect(items.last()).toHaveCSS("opacity", "1");
});

test("cards are solid with no blur; the page has the soft accent glow at the top", async ({ page }) => {
  await page.goto("/");
  const card = page.locator(".glass").first();
  await expect(card).toBeVisible();
  expect(await card.evaluate((el) => getComputedStyle(el).backdropFilter)).toBe("none");
  expect(await card.evaluate((el) => getComputedStyle(el).backgroundImage)).toBe("none");
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundImage)).toMatch(/^radial-gradient/);
  await expect(page.locator(".aurora")).toHaveCount(0);
});
