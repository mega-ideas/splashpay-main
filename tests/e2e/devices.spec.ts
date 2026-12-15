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

type Fit = { overflowX: number; clipped: string[]; offscreen: string[]; underNav: string | null; focusUnderNav: string | null; textInNav: string[] };

/** What doesn't fit: sideways scroll, cut-off single-line text that isn't meant
 * to truncate, controls outside the screen, and content stuck under the nav. */
async function measure(page: import("@playwright/test").Page): Promise<Fit> {
  // Widgets fill in after load (prices, activity, rates), so sit at the bottom
  // and wait until the page stops growing: measuring a page that then grows
  // under the nav would blame the layout for a slow fetch.
  let last = -1;
  for (let i = 0; i < 20; i++) {
    const h = await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
      return document.documentElement.scrollHeight;
    });
    if (h === last) break;
    last = h;
    await page.waitForTimeout(250);
  }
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
    let focusUnderNav: string | null = null;
    const textInNav: string[] = [];
    const nav = document.querySelector<HTMLElement>("nav[aria-label='Main'], nav[aria-label='Trade']");
    const main = document.querySelector<HTMLElement>("main");
    if (nav && main && visible(nav)) {
      const navBox = nav.getBoundingClientRect();
      const navTop = navBox.top;
      const items = Array.from(main.querySelectorAll<HTMLElement>("p, a, button, h2, h3, li")).filter(visible);
      const lowest = (els: HTMLElement[]) => els.reduce<HTMLElement | null>((a, b) => (!a || b.getBoundingClientRect().bottom > a.getBoundingClientRect().bottom ? b : a), null);
      const last = lowest(items);
      if (last && last.getBoundingClientRect().bottom > navTop + 1 && last.getBoundingClientRect().top < vh) underNav = label(last);

      // The last focusable thing (a bottom bar's button, say) sits above the nav's top edge.
      const focusables = Array.from(main.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, [tabindex]:not([tabindex='-1'])")).filter(visible);
      const lastFocusable = lowest(focusables);
      if (lastFocusable && lastFocusable.getBoundingClientRect().bottom > navTop + 1) focusUnderNav = label(lastFocusable);

      // No text sits inside the nav's box: nothing shows between the round button and the pill.
      const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = (node.textContent ?? "").trim();
        const parent = node.parentElement;
        if (!text || !parent || !visible(parent) || nav.contains(node)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of Array.from(range.getClientRects())) {
          if (r.width > 0 && r.height > 0 && r.bottom > navBox.top && r.top < navBox.bottom && r.right > navBox.left && r.left < navBox.right) {
            textInNav.push(text.slice(0, 40));
            break;
          }
        }
      }
    }

    return { overflowX: document.documentElement.scrollWidth - vw, clipped, offscreen, underNav, focusUnderNav, textInNav };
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
        if (fit.focusUnderNav) problems.push(`${path}: focusable under the nav: ${fit.focusUnderNav}`);
        for (const t of fit.textInNav) problems.push(`${path}: text inside the nav's box: ${t}`);
      }
      expect(problems).toEqual([]);
    });
  });
}

test("at 320 px every nav target is at least 44×44 and Scan is labelled Scan to pay", async ({ page }, info) => {
  test.skip(info.project.name === "dark", "layout is the same in both themes");
  await page.setViewportSize({ width: 320, height: 693 });
  // One bar on every screen since 15 Dec 2026, so the narrowest phone has to
  // fit all five tabs at 44 px rather than two smaller sets.
  for (const path of ["/", "/market", "/grow"]) {
    await page.goto(path);
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav).toBeVisible();
    const links = nav.getByRole("link");
    const n = await links.count();
    expect(n).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < n; i++) {
      const box = await links.nth(i).boundingBox();
      const name = await links.nth(i).getAttribute("aria-label") ?? (await links.nth(i).innerText());
      expect(box, `${path} ${name}`).not.toBeNull();
      expect(box!.width, `${path} ${name} width`).toBeGreaterThanOrEqual(44);
      expect(box!.height, `${path} ${name} height`).toBeGreaterThanOrEqual(44);
    }
  }
  await page.goto("/");
  const scan = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Scan to pay" });
  await expect(scan).toHaveAttribute("aria-label", "Scan to pay");
  await expect(scan).toHaveAttribute("href", "/scan");
  // The lit circle is 36 px, white icon on the accent.
  const circle = scan.locator("span").first();
  const box = await circle.boundingBox();
  expect(Math.round(box!.width)).toBe(36);
  expect(Math.round(box!.height)).toBe(36);
});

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

test("the frame is a centred phone column up to 1024px, and opens out above it", async ({ page }, info) => {
  test.skip(info.project.name === "dark", "layout is the same in both themes");
  const frame = page.locator(".app-frame");

  // Tablet: still the phone column, centred, with the floating nav.
  await page.setViewportSize({ width: 900, height: 1000 });
  await page.goto("/");
  const narrow = await frame.boundingBox();
  expect(narrow).not.toBeNull();
  expect(narrow!.width).toBeLessThanOrEqual(440);
  expect(Math.abs(narrow!.x + narrow!.width / 2 - 450)).toBeLessThanOrEqual(2);
  await expect(page.locator(".bottom-nav")).toBeVisible();

  // Laptop: the frame opens out and the side rail takes over (globals.css:
  // 440px on a laptop left the app a strip in a field of empty page). It
  // still stops well short of the viewport, so the page keeps its margins.
  await page.setViewportSize({ width: 1280, height: 800 });
  const wide = await frame.boundingBox();
  expect(wide).not.toBeNull();
  expect(wide!.width).toBeGreaterThan(440);
  expect(wide!.width).toBeLessThanOrEqual(1180);
  expect(Math.abs(wide!.x + wide!.width / 2 - 640)).toBeLessThanOrEqual(2);
  await expect(page.locator(".side-rail")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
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
