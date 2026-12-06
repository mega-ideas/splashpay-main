import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Page } from "@playwright/test";
import { test, expect, signIn, signInWithCachedProof, fakeApi, json } from "./fixtures/api";
import { checkout, review } from "./fixtures/checkout";

// Screenshots for side-by-side design review (run with `--grep @screens`).
// Each project (light, dark) saves the app's main screens and, when the
// gitignored design preview is present, the same screens from the preview.
// Nothing is compared automatically: these are for a person to look at.
//
// Output: test-results/screens/<project>/<name>.png. Playwright wipes
// test-results/ at the start of every run, so copy a set elsewhere to keep it.

const OUT = (project: string) => path.join("test-results", "screens", project);
const PREVIEW = path.resolve("private", "splashz-preview.html");

test.use({ reducedMotion: "reduce" });

async function settle(page: Page) {
  // Signed-in screens poll (deposits, orders), so network idle may never come.
  await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
  // Fonts and the last data fetches paint after network idle.
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

const SCREENS: Array<[name: string, url: string]> = [
  ["home", "/"],
  ["grow", "/grow"],
  ["market", "/market"],
  ["card", "/card"],
  ["me", "/me"],
  ["more", "/more"],
];

test.describe("design screenshots", { tag: "@screens" }, () => {
  for (const [name, url] of SCREENS) {
    test(`app: ${name}`, async ({ page }, info) => {
      await signIn(page);
      await page.goto(url);
      await settle(page);
      const dir = OUT(info.project.name);
      mkdirSync(dir, { recursive: true });
      await page.screenshot({ path: path.join(dir, `${name}.png`) });
      await page.screenshot({ path: path.join(dir, `${name}-full.png`), fullPage: true });
    });
  }

  // Each theme (D56) in this project's light or dark: Home, the approve sheet
  // and Card. Saved as theme-<palette>-<screen>.png.
  for (const palette of ["clean", "lime", "midnight", "coral"]) {
    test(`theme: ${palette}`, async ({ page }, info) => {
      await page.addInitScript((v) => localStorage.setItem("splashz-theme", v), palette);
      await signInWithCachedProof(page);
      await fakeApi(page, {
        "/api/orders/quote": (route) => json(route, review(350, [{ itemId: "a", name: "Kopi O", qty: 1, unitSen: 350 }])),
        "/api/orders": (route) => json(route, checkout(350), 201),
      });
      const dir = OUT(info.project.name);
      mkdirSync(dir, { recursive: true });

      await page.goto("/");
      await settle(page);
      await page.screenshot({ path: path.join(dir, `theme-${palette}-home.png`) });

      await page.goto("/card");
      await settle(page);
      await page.screenshot({ path: path.join(dir, `theme-${palette}-card.png`) });

      await page.goto("/m/kopi-corner/t/7");
      await page.getByRole("button", { name: "Add Kopi O" }).click();
      await page.getByRole("button", { name: "Pay with Splashz" }).click();
      await page.getByRole("button", { name: "Pay RM 3.50" }).click();
      await expect(page.getByRole("dialog", { name: "Pay Kopi Corner" })).toBeVisible();
      await settle(page);
      await page.screenshot({ path: path.join(dir, `theme-${palette}-approve.png`) });
    });
  }

  test("preview: home, grow, card, market and the More sheet", async ({ page }, info) => {
    test.skip(!existsSync(PREVIEW), "private/splashz-preview.html isn't in this checkout");
    await page.goto(pathToFileURL(PREVIEW).href);
    await page.evaluate((sz) => {
      document.documentElement.dataset.sz = sz;
    }, info.project.name);
    const device = page.locator("#device");
    await expect(device).toBeVisible();
    // The preview scales its phone frame to fit the window: show it at 1:1.
    await device.evaluate((el) => {
      (el as HTMLElement).style.transform = "none";
    });
    const dir = OUT(info.project.name);
    mkdirSync(dir, { recursive: true });
    for (const tab of ["home", "grow", "card", "market"]) {
      await page.locator(`#nav [data-tab="${tab}"]`).click();
      await page.waitForTimeout(700);
      await device.screenshot({ path: path.join(dir, `preview-${tab}.png`) });
    }
    await page.locator('#nav [data-tab="home"]').click();
    await page.waitForTimeout(500);
    await page.locator('.act[data-act="more"]').click();
    await page.waitForTimeout(1000);
    await device.screenshot({ path: path.join(dir, "preview-more.png") });
  });
});
