import { test, expect, signIn } from "./fixtures/api";

// Screen fit on real phone sizes, not just the 390 px the other specs use.
// Sizes are CSS pixels (what the browser reports), portrait unless noted.
// "iPhone 15, Display Zoom" is what an iPhone 15 reports with the larger-text
// display setting on: 320 px wide.
const DEVICES = [
  { name: "iPhone 15 / 15 Pro", width: 393, height: 852 },
  { name: "iPhone 15 Pro Max", width: 430, height: 932 },
  { name: "iPhone SE", width: 375, height: 667 },
  { name: "iPhone 15, Display Zoom", width: 320, height: 693 },
  { name: "Small Android", width: 360, height: 740 },
  { name: "Pixel 8", width: 412, height: 915 },
] as const;

const SCREENS = [
  "/",
  "/grow",
  "/market",
  "/card",
  "/scan",
  "/send",
  "/receive",
  "/add",
  "/cash-out",
  "/m/kopi-corner/t/7",
  "/shops",
  "/me",
  "/more",
  "/zeke",
] as const;

type Fit = { overflowX: number; clipped: string[]; offscreen: string[]; underNav: string | null };

/** What doesn't fit: sideways scroll, cut-off single-line text that isn't meant
 * to truncate, controls outside the screen, and content stuck under the nav. */
async function measure(page: import("@playwright/test").Page): Promise<Fit> {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(150);
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const label = (el: Element) => (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
    const visible = (el: HTMLElement) => {
      const s = getComputedStyle(el);
      return el.offsetWidth > 0 && el.offsetHeight > 0 && s.visibility !== "hidden" && !el.closest("[aria-hidden=true], [inert]");
    };

    // Buttons and links whose box runs off the left or right edge.
    const offscreen = Array.from(document.querySelectorAll<HTMLElement>("button, a[href], input, [role=switch], [role=tab]"))
      .filter(visible)
      .filter((el) => !el.closest("[data-scroll-x], .overflow-x-auto, .snap-x"))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.left < -1 || r.right > vw + 1;
      })
      .map(label);

    // Text that overflows its own box without an ellipsis (the content is cut).
    const clipped = Array.from(document.querySelectorAll<HTMLElement>("main h1, main h2, main p, main button, main a, nav a"))
      .filter(visible)
      .filter((el) => {
        const s = getComputedStyle(el);
        if (s.textOverflow === "ellipsis") return false;
        if (s.overflowX === "visible" && s.overflow === "visible") return false;
        return el.scrollWidth > el.clientWidth + 1;
      })
      .map(label);

    // Scrolled to the bottom, the last thing on the page clears the floating nav.
    let underNav: string | null = null;
    const nav = document.querySelector<HTMLElement>("nav[aria-label='Main']");
    const main = document.querySelector<HTMLElement>("main");
    if (nav && main && visible(nav)) {
      const navTop = nav.getBoundingClientRect().top;
      const items = Array.from(main.querySelectorAll<HTMLElement>("p, a, button, h2, h3, li")).filter(visible);
      const last = items.reduce<HTMLElement | null>((a, b) => (!a || b.getBoundingClientRect().bottom > a.getBoundingClientRect().bottom ? b : a), null);
      if (last && last.getBoundingClientRect().bottom > navTop + 1 && last.getBoundingClientRect().top < vh) underNav = label(last);
    }

    return { overflowX: document.documentElement.scrollWidth - vw, clipped, offscreen, underNav };
  });
}

for (const d of DEVICES) {
  test.describe(d.name, () => {
    test.use({ viewport: { width: d.width, height: d.height } });

    test(`every main screen fits ${d.width}×${d.height}`, async ({ page }, info) => {
      test.skip(info.project.name === "dark", "layout is the same in both themes");
      test.setTimeout(120_000);
      await signIn(page);
      const problems: string[] = [];
      for (const path of SCREENS) {
        await page.goto(path);
        await page.waitForLoadState("networkidle").catch(() => {});
        const fit = await measure(page);
        if (fit.overflowX > 0) problems.push(`${path}: scrolls sideways by ${fit.overflowX}px`);
        for (const c of fit.offscreen) problems.push(`${path}: off screen: ${c}`);
        for (const c of fit.clipped) problems.push(`${path}: text cut off: ${c}`);
        if (fit.underNav) problems.push(`${path}: under the nav: ${fit.underNav}`);
      }
      expect(problems).toEqual([]);
    });
  });
}

test("landscape iPhone 15 doesn't scroll sideways", async ({ page }, info) => {
  test.skip(info.project.name === "dark", "layout is the same in both themes");
  await page.setViewportSize({ width: 852, height: 393 });
  await signIn(page);
  for (const path of ["/", "/send", "/m/kopi-corner/t/7"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("on a tablet or desktop the app stays phone-width and centred", async ({ page }, info) => {
  test.skip(info.project.name === "dark", "layout is the same in both themes");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const box = await page.locator(".app-frame").boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeLessThanOrEqual(440);
  expect(Math.abs(box!.x + box!.width / 2 - 640)).toBeLessThanOrEqual(2);
});

const INSTAGRAM_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone15,4; iOS 18_1; en_MY; en; scale=3.00; 1179x2556; 653958024)";

test.describe("inside a social app's built-in browser", () => {
  test.use({ userAgent: INSTAGRAM_IOS });

  test("says to open Splashz in the phone's browser, offers Copy link, and can be hidden", async ({ page }, info) => {
    test.skip(info.project.name === "dark", "same in both themes");
    await page.goto("/");
    const note = page.getByRole("note", { name: "Open in your browser" });
    await expect(note).toContainText("You're in an app's built-in browser");
    await expect(note).toContainText("Open in browser");
    // No brand names in the notice.
    expect(await note.innerText()).not.toMatch(/Instagram|Safari|Chrome|Facebook|TikTok/i);
    await expect(note.getByRole("button", { name: "Copy link" })).toBeVisible();
    // iOS has no intent link.
    await expect(note.getByRole("link", { name: "Open in browser" })).toHaveCount(0);
    await note.getByRole("button", { name: "Hide this notice" }).click();
    await expect(note).toHaveCount(0);
    await page.goto("/grow");
    await expect(page.getByRole("note", { name: "Open in your browser" })).toHaveCount(0);
  });
});

test("a normal phone browser sees no notice", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Welcome", { exact: true })).toBeVisible();
  // The notice is decided after hydration; give it the chance to appear.
  await page.waitForLoadState("networkidle").catch(() => {});
  await expect(page.getByRole("note", { name: "Open in your browser" })).toHaveCount(0);
});
