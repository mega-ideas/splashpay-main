import { test, expect } from "./fixtures/api";

// The Home "Money actions" row and the More page's tiles. The Prism restyle
// (13 Dec) swapped the four animated line glyphs for the Blueprint
// illustrations, so the glyph-motion assertions went with them; what the
// tests still hold the UI to is the part that matters either way - links keep
// their names and targets, the pictures stay out of the accessibility tree,
// touch targets stay at least 44 px, and reduced motion means nothing moves.
//
// The old glyphs are still in components/motion/action-icons.tsx if the
// illustrated cards are ever reverted.

const ACTIONS = [
  ["Add", "/add"],
  ["Receive", "/receive"],
  ["Send", "/send"],
  ["More", "/more"],
] as const;

/**
 * How long a motion is given to finish before the test calls it stuck.
 *
 * These polls assert that motion ENDS - at rest, or handed back to CSS - not
 * that it ends quickly. The clock starts at goto(), so the budget also covers
 * page load, hydration and GSAP's first frame, which on a loaded machine is
 * the slow part: the animations themselves are under a second. A 3 s budget
 * made these speed tests by accident and they timed out in full runs while
 * passing on their own. Generous on purpose - something that never settles
 * still fails, just later - and two of these still sit inside the 45 s test
 * timeout.
 */
const SETTLES = 10_000;

test("each money action still opens its screen", async ({ page }) => {
  await page.goto("/");
  const actions = page.getByRole("navigation", { name: "Money actions" });
  for (const [label, path] of ACTIONS) {
    await actions.getByRole("link", { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await page.goBack();
  }
});

test("money actions: one decorative illustration each, hidden from screen readers, 44 px targets", async ({ page }) => {
  await page.goto("/");
  const actions = page.getByRole("navigation", { name: "Money actions" });
  for (const [label, href] of ACTIONS) {
    const link = actions.getByRole("link", { name: label, exact: true });
    await expect(link).toHaveAttribute("href", href);
    // Exactly one picture, and it is decorative: the label beside it already
    // says what the card is, so a screen reader must not hear it twice.
    const art = link.locator("img");
    await expect(art).toHaveCount(1);
    await expect(art).toHaveAttribute("alt", "");
    await expect(art).toHaveAttribute("aria-hidden", "true");
    // It has to have actually loaded - a broken source would leave the card
    // looking empty and nothing else here would notice.
    expect(await art.evaluate((el) => (el as HTMLImageElement).naturalWidth), `${label} art loaded`).toBeGreaterThan(0);
    const box = await link.boundingBox();
    expect(box, label).not.toBeNull();
    expect(box!.width, `${label} width`).toBeGreaterThanOrEqual(44);
    expect(box!.height, `${label} height`).toBeGreaterThanOrEqual(44);
  }
});

test("with motion on, every action keeps drifting, each on its own timing", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const actions = page.getByRole("navigation", { name: "Money actions" });
  await expect(actions).toBeVisible();
  // The four illustrations float for as long as the screen is open: that is
  // the point of the row, not an entrance that forgot to stop. One per action.
  await expect
    .poll(async () => actions.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length), { timeout: SETTLES })
    .toBe(4);

  // Four different periods, so the row never pulses as a block.
  const periods = await actions.evaluate((el) =>
    el
      .getAnimations({ subtree: true })
      .filter((a) => a.playState === "running")
      .map((a) => Math.round(Number((a.effect?.getComputedTiming().duration as number) ?? 0)))
  );
  expect(new Set(periods).size, `periods ${periods.join()}`).toBe(4);

  await expect(actions.getByRole("link", { name: "Send", exact: true })).toBeVisible();
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the action row is shown at once, with nothing moving", async ({ page }) => {
    await page.goto("/");
    const actions = page.getByRole("navigation", { name: "Money actions" });
    await expect(actions).toBeVisible();
    // Shown at once, not faded in.
    expect(await actions.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");

    const check = async () => {
      // Reduced motion does not remove animations, it makes them
      // instantaneous (globals.css sets animation-duration to 0.01ms), so a
      // single read can land inside that sliver and see one still "running" -
      // which is why this polls. One that really keeps going never clears.
      await expect
        .poll(async () => actions.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length))
        .toBe(0);
      for (const img of await actions.locator("img").all()) {
        expect(await img.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
      }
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
    // 17 live tiles (Add, Send, Receive, Recipients, Cash out, Assets, Scan,
    // Shops, Zeke, Explore, Markets, Trade, Business, Me, Security, Theme,
    // Splashz Card). Concepts are not among them: CONCEPTS_ENABLED is off here.
    expect(await tiles.count()).toBe(17);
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
    .poll(async () => (await tiles.evaluateAll((els) => els.every((el) => (el as HTMLElement).style.cssText === ""))), { timeout: SETTLES })
    .toBe(true);
  // Every tile is a live link at full opacity: round 1 removed the dimmed "Soon" tiles.
  await expect(page.getByRole("group")).toHaveCount(0);
  for (const el of await tiles.all()) expect(Number(await el.evaluate((n) => getComputedStyle(n).opacity))).toBe(1);
  await page.getByRole("link", { name: "Explore", exact: true }).click();
  await expect(page).toHaveURL(/\/grow\/explore$/);
});
