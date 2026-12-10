import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures/api";

// The Home "Money actions" icons move (Add drops, Receive assembles,
// Send flies, More folds), and the More page's tiles settle in. Motion must
// never get in the way: links keep their names and targets, touch targets
// stay at least 44 px, and reduced motion means nothing moves at all.

const ACTIONS = [
  ["Add", "/add", "deposit"],
  ["Receive", "/receive", "receive"],
  ["Send", "/send", "send"],
  ["More", "/more", "more"],
] as const;

/**
 * Every moving part's transform as a matrix (identity when it rests), plus
 * any inline opacity or style transform GSAP left behind.
 */
async function iconParts(page: Page) {
  return page.locator('nav[aria-label="Money actions"] svg[data-action-icon] [data-part]').evaluateAll((els) =>
    els.map((el) => {
      const g = el as SVGGraphicsElement;
      const m = g.transform.baseVal.consolidate()?.matrix;
      return {
        part: el.getAttribute("data-part"),
        hasTransformAttr: el.hasAttribute("transform"),
        matrix: m ? [m.a, m.b, m.c, m.d, m.e, m.f] : [1, 0, 0, 1, 0, 0],
        opacity: getComputedStyle(el).opacity,
      };
    }),
  );
}

const IDENTITY = [1, 0, 0, 1, 0, 0];
const atRest = (matrix: number[]) => matrix.every((v, i) => Math.abs(v - (IDENTITY[i] ?? 0)) < 1e-3);

test("each money action still opens its screen", async ({ page }) => {
  await page.goto("/");
  const actions = page.getByRole("navigation", { name: "Money actions" });
  for (const [label, path] of ACTIONS) {
    await actions.getByRole("link", { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await page.goBack();
  }
});

test("money actions: one inline icon each, hidden from screen readers, 44 px targets", async ({ page }) => {
  await page.goto("/");
  const actions = page.getByRole("navigation", { name: "Money actions" });
  for (const [label, href, kind] of ACTIONS) {
    const link = actions.getByRole("link", { name: label, exact: true });
    await expect(link).toHaveAttribute("href", href);
    const icon = link.locator(`svg[data-action-icon="${kind}"]`);
    await expect(icon).toHaveCount(1);
    await expect(icon).toHaveAttribute("aria-hidden", "true");
    const box = await link.boundingBox();
    expect(box, label).not.toBeNull();
    expect(box!.width, `${label} width`).toBeGreaterThanOrEqual(44);
    expect(box!.height, `${label} height`).toBeGreaterThanOrEqual(44);
  }
});

test("with motion on, the icons play and come back to rest", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const actions = page.getByRole("navigation", { name: "Money actions" });
  await expect(actions).toBeVisible();
  // Entrance cascade plus the longest icon motion is well under 1.5 s.
  await expect
    .poll(async () => (await iconParts(page)).every((p) => atRest(p.matrix) && p.opacity === "1"), { timeout: 3000 })
    .toBe(true);

  // Hovering replays the motion, which again ends at rest.
  await actions.getByRole("link", { name: "Send", exact: true }).hover();
  await expect
    .poll(async () => (await iconParts(page)).every((p) => atRest(p.matrix) && p.opacity === "1"), { timeout: 3000 })
    .toBe(true);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("icons stay still: no transforms, no fades, even on hover and focus", async ({ page }) => {
    await page.goto("/");
    const actions = page.getByRole("navigation", { name: "Money actions" });
    await expect(actions).toBeVisible();
    // The row is shown at once, not faded in.
    expect(await actions.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");

    const check = async () => {
      const parts = await iconParts(page);
      expect(parts.length).toBeGreaterThanOrEqual(4);
      for (const p of parts) {
        expect(p.hasTransformAttr, `${p.part} transform`).toBe(false);
        expect(p.opacity, `${p.part} opacity`).toBe("1");
      }
      const running = await actions.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);
      expect(running).toBe(0);
    };

    await check();
    for (const [label] of ACTIONS) {
      await actions.getByRole("link", { name: label, exact: true }).hover();
    }
    await page.keyboard.press("Tab");
    await page.waitForTimeout(400);
    await check();
  });

  test("More shows every tile at once", async ({ page }) => {
    await page.goto("/more");
    await expect(page.getByRole("heading", { name: "More" })).toBeVisible();
    const tiles = page.locator("[data-tile]");
    // 16 live tiles since round 1 (Add, Send, Receive, Recipients, Cash out, Assets, Scan, Shops, Zeke, Explore, Trade, Business, Me, Security, Theme, Splashz Card).
    expect(await tiles.count()).toBe(16);
    const styles = await tiles.evaluateAll((els) => els.map((el) => ({ inline: (el as HTMLElement).style.cssText, opacity: getComputedStyle(el).opacity })));
    for (const s of styles) {
      expect(s.inline).toBe("");
      expect(Number(s.opacity)).toBeGreaterThan(0.5);
    }
  });
});

test("More: tiles settle in and end at their own opacity", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/more");
  await expect(page.getByRole("heading", { name: "More" })).toBeVisible();
  const tiles = page.locator("[data-tile]");
  // Once the cascade ends, GSAP has handed every tile back to its CSS.
  await expect
    .poll(async () => (await tiles.evaluateAll((els) => els.every((el) => (el as HTMLElement).style.cssText === ""))), { timeout: 3000 })
    .toBe(true);
  // Every tile is a live link at full opacity: round 1 removed the dimmed "Soon" tiles.
  await expect(page.getByRole("group")).toHaveCount(0);
  for (const el of await tiles.all()) expect(Number(await el.evaluate((n) => getComputedStyle(n).opacity))).toBe(1);
  await page.getByRole("link", { name: "Explore", exact: true }).click();
  await expect(page).toHaveURL(/\/grow\/explore$/);
});
