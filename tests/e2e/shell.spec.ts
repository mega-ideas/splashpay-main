import { test, expect, signIn, fakeApi } from "./fixtures/api";
import { E2E_WALLET } from "./fixtures/addresses";

const SCREENS = [
  "/",
  "/grow",
  "/grow/how",
  "/history",
  "/market",
  "/market/solana",
  "/zeke",
  "/send",
  "/receive",
  "/cash-out",
  "/add",
  "/add/link",
  "/card",
  "/me/security",
  "/me/theme",
  "/m/kopi-corner/t/7",
  "/shop/kopi-corner",
  "/scan",
  "/assets",
  "/assets/USDC",
  "/assets/MYRC",
  "/recipients",
  "/recipients/new",
  "/shops",
  "/shops/kopi-corner",
  "/business",
  "/business/shop/start",
  "/business/shop/details",
  "/business/shop/verify",
  "/business/shop/menu-photo",
  "/business/shop/tables",
  "/business/shop/ready",
  "/more",
  "/admin",
  "/me",
  "/me/photo",
  "/me/sns",
  "/me/verify",
  "/grow/explore",
  "/grow/earn",
  "/grow/jupiter-lend-usdc",
];

// Round 1: parts that aren't built or signed are 404s until their flag is on,
// not "Coming soon" screens.
// /grow/funds left this list on 14 Dec: it stopped being a stub for funds
// that do not exist and became real tokenized bond funds that do, each a link
// to its issuer. FUNDS_ENABLED now gates only our own planned funds inside it.
const GATED = ["/trade/perps", "/trade/collectibles", "/zeke/allowance"];

test("gated routes are 404s while their flags are off", async ({ page }) => {
  for (const path of GATED) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(404);
  }
});

test("home, signed out: honest copy, no fake balance", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Welcome", { exact: true })).toBeVisible();
  await expect(page.getByText("Splashz never holds your money. It stays in your own wallet.")).toBeVisible();
  await expect(page.getByText("Sign-in is unavailable right now.")).toBeVisible();
  // One word on screen beside the greeting; the full label for screen readers.
  const chip = page.getByTitle("Judge mode · devnet");
  await expect(chip).toBeVisible();
  await expect(chip).toHaveText("Judge mode · Devnet");
  // The greeting isn't squeezed: "Welcome" shows in full.
  const welcome = page.getByText("Welcome", { exact: true });
  expect(await welcome.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(page.getByText("Price data by CoinGecko · Splashz never holds your money")).toBeVisible();
  await expect(page.getByText("Wallet balance").first()).toBeVisible();
});

test("home, signed in: balance from the wallet and both units", async ({ page }) => {
  await signIn(page);
  await page.goto("/");
  // Greets by display name, else @handle (the faked /api/me has @sky), else the short wallet.
  await expect(page.getByText("@sky", { exact: true })).toBeVisible();
  // 25 USDC at RM 4.19 (faked CoinGecko rate).
  await expect(page.locator('[aria-label="RM 104.75"]')).toBeVisible();
  // en-MY opens in ringgit; the chip switches the whole app, not one screen.
  await page.getByRole("button", { name: "Show amounts in - MYR" }).click();
  await page.getByRole("dialog", { name: "Show amounts in" }).getByRole("radio", { name: /^USD/ }).click();
  await expect(page.getByRole("button", { name: "Show amounts in - USD" })).toBeVisible();
  await expect(page.locator('[aria-label="US$ 25.00"]')).toBeVisible();
  // Round 1: Assets left the nav; tapping the balance opens it.
  await expect(page.getByRole("main").getByRole("link", { name: "See your assets" })).toHaveAttribute("href", "/assets");
  await expect(page.getByText("No payments yet. Scan a café's table QR to order.")).toBeVisible();
});

test("home greets by display name, and never by wallet address", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/me": { handle: "sky", displayName: "Sky Firdaus" } });
  await page.goto("/");
  await expect(page.getByText("Sky Firdaus", { exact: true })).toBeVisible();
  // Zeke is the face until someone sets a photo (decorative in the header,
  // so there is nothing to name): two letters cut from a wallet address were
  // never a portrait.
  await expect(page.getByText("SF", { exact: true })).toHaveCount(0);

  // With no name there is just the greeting. The address is in Settings, not
  // over the top of Home: it is the one thing nobody needs at a glance and
  // the one thing a shoulder-surfer would want.
  await fakeApi(page, { "/api/me": { handle: null } });
  await page.reload();
  const short = `${E2E_WALLET.slice(0, 4)}\u2026${E2E_WALLET.slice(-4)}`;
  await expect(page.getByRole("region", { name: "Total balance" })).toBeVisible();
  await expect(page.getByText(short)).toHaveCount(0);
  await expect(page.getByText(E2E_WALLET)).toHaveCount(0);
});

/**
 * Drag across the nav in several steps, the way a thumb does: one jump is a
 * click, not a pan, and the gesture needs intermediate moves to be read as
 * one.
 */
async function swipeNav(page: import("@playwright/test").Page, dx: number) {
  // The tab strip itself, not the whole bar: the bar also holds the round
  // mode button, and starting the drag on that is not this gesture.
  const strip = page.locator('nav[aria-label="Main"] ul, nav[aria-label="Trade"] ul').first();
  await expect(strip).toBeVisible();
  // The bar fades and scales in. Pan on a still-animating element reads the
  // wrong coordinates, so let the entrance finish before touching it - a
  // person would be doing the same thing, looking at it first.
  await page.waitForTimeout(450);
  const box = (await strip.boundingBox())!;
  const y = box.y + box.height / 2;
  const from = box.x + box.width / 2 - dx / 2;
  await page.mouse.move(from, y);
  await page.mouse.down();
  // Spread the move over frames. Fired back to back they arrive in one frame
  // and the pan never starts; on a busy page, 8 of them still got coalesced.
  // A real thumb takes 200-300ms and sends far more than this, so the slow
  // version is the truthful one rather than a concession to the test.
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(from + (dx * i) / 12, y);
    await page.waitForTimeout(24);
  }
  await page.mouse.up();
  await page.waitForTimeout(120);
}

// Swiping the bar moves the selector, so dragging right goes right - you are
// pushing the bubble, not scrolling a page under it. It stops at both ends
// rather than wrapping, because a nav that loops puts Card next to Home.
//
// One swipe per test, each from a fresh load: chained gestures were flaky,
// the second pointerdown landing in the same frame as the first pointerup.
// That is a property of driving a gesture from a script, not of the nav.
test("a swipe right across the nav moves to the next tab", async ({ page }) => {
  await page.goto("/grow");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Earn" })).toHaveAttribute("aria-current", "page");
  await swipeNav(page, 110);
  await expect(page).toHaveURL(/\/card$/);
  await expect(nav.getByRole("link", { name: "Card" })).toHaveAttribute("aria-current", "page");
});

test("a swipe left across the nav moves to the previous tab", async ({ page }) => {
  await page.goto("/card");
  const nav = page.getByRole("navigation", { name: "Main" });
  await swipeNav(page, -110);
  await expect(page).toHaveURL(/\/grow$/);
  await expect(nav.getByRole("link", { name: "Earn" })).toHaveAttribute("aria-current", "page");
});

test("a swipe past the last tab stays where it is", async ({ page }) => {
  await page.goto("/card");
  await swipeNav(page, 110);
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Card" })).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(/\/card$/);
});

// A short drag is a hesitation, not a decision.
test("a small drag across the nav changes nothing", async ({ page }) => {
  await page.goto("/grow");
  await swipeNav(page, 20);
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Earn" })).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(/\/grow$/);
});

test("the bottom nav moves between all five tabs", async ({ page }) => {
  // The two-mode bar - Pay tabs, with a button that swapped the whole set for
  // Trade tabs - was replaced on 15 Dec 2026 by one bar of five flat tabs, the
  // shape D48 asked for. Nobody has to learn that the bar has modes, and no
  // tab is reachable only by first switching mode.
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");

  await nav.getByRole("link", { name: "Earn" }).click();
  await expect(page).toHaveURL(/\/grow$/);
  await expect(page.getByRole("heading", { name: "Earn", exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Earn" })).toHaveAttribute("aria-current", "page");

  await nav.getByRole("link", { name: "Card" }).click();
  await expect(page).toHaveURL(/\/card$/);
  await expect(page.getByRole("heading", { name: "Card", exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Card" })).toHaveAttribute("aria-current", "page");

  // Market is a tab of its own now, not a mode you have to switch into.
  await nav.getByRole("link", { name: "Market" }).click();
  await expect(page).toHaveURL(/\/market$/);
  await expect(nav.getByRole("link", { name: "Market" })).toHaveAttribute("aria-current", "page");

  // Scan opens the camera screen.
  await expect(nav.getByRole("link", { name: "Scan to pay" })).toHaveAttribute("href", "/scan");

  await nav.getByRole("link", { name: "Home" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("the nav paints above its backdrop fade", async ({ page }) => {
  // The fade behind the nav is a positioned sibling with a z-index. Pointer events pass through it and
  // every box check passes even when it covers the pills, so check the stacking order itself, and the
  // pixels: the pill's background must differ from the page background behind it.
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Home" })).toBeVisible();
  const z = await page.evaluate(() => {
    const num = (el: Element | null) => Number(getComputedStyle(el as Element).zIndex);
    return { fade: num(document.querySelector("[data-nav-fade]")), pills: num(document.querySelector("[data-nav-pills]")) };
  });
  expect(z.pills).toBeGreaterThan(z.fade);
  // One pixel in the middle of the bar against one just below it, where only the fade (the page
  // colour) shows. The bar carries its own background and border; a bar the fade paints over
  // reads as the page, and the two pixels come back identical.
  const bar = (await nav.locator("[data-nav-pills]").boundingBox())!;
  const inside = await page.screenshot({ clip: { x: bar.x + bar.width / 2, y: bar.y + bar.height / 2, width: 1, height: 1 } });
  const below = await page.screenshot({ clip: { x: bar.x + bar.width / 2, y: bar.y + bar.height + 6, width: 1, height: 1 } });
  expect(inside.equals(below)).toBe(false);
});

test("one nav, five tabs: Home, Market, Scan, Earn, Card - and no second mode", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link")).toHaveText(["Home", "Market", "Scan", "Earn", "Card"]);
  for (const gone of ["Recipients", "Assets", "Zeke"]) await expect(nav.getByRole("link", { name: gone })).toHaveCount(0);
  // The header has no Scan icon any more; the nav's Scan is the one.
  await expect(page.getByRole("link", { name: "Scan a QR" })).toHaveCount(0);
  // Nothing swaps the bar for another set of tabs, on any tab.
  for (const path of ["/", "/grow", "/market", "/card"]) {
    await page.goto(path);
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Trade" })).toHaveCount(0);
    for (const gone of ["Switch to Trade", "Switch to Pay"]) {
      await expect(page.getByRole("link", { name: gone })).toHaveCount(0);
    }
  }
});

test("every tab header has the Zeke button; Back returns to the tab it came from", async ({ page }) => {
  await signIn(page);
  for (const path of ["/", "/grow", "/card", "/market"]) {
    await page.goto(path);
    const zeke = page.locator("header").first().getByRole("link", { name: "Ask Zeke", exact: true });
    await expect(zeke).toBeVisible();
    await zeke.click();
    await expect(page).toHaveURL(/\/zeke\?from=/);
    await expect(page.getByRole("heading", { name: "Zeke", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Back", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path === "/" ? "/" : path}$`));
  }
});

test("Zeke ignores an unsafe from and goes back Home", async ({ page }) => {
  await page.goto("/zeke?from=//evil.example&context=market");
  await expect(page.getByRole("link", { name: "Back", exact: true })).toHaveAttribute("href", "/");
});

test("money actions open their screens", async ({ page }) => {
  await page.goto("/");
  const actions = page.getByRole("navigation", { name: "Money actions" });
  for (const [label, path] of [
    ["Add", "/add"],
    ["Receive", "/receive"],
    ["Send", "/send"],
    ["More", "/more"],
  ] as const) {
    await actions.getByRole("link", { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await page.goBack();
  }
});

test("the theme follows the phone setting", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", info.project.name);
});

test("the card screen is a concept with sample data", async ({ page }) => {
  await page.goto("/card");
  await expect(page.getByRole("note")).toHaveText("Concept with sample data. Splashz Card isn't available.");
  await expect(page.getByRole("img", { name: "Splashz Card concept, sample card ending 4821" })).toBeVisible();
  await expect(page.getByText("Splashz is a non-custodial interface: it doesn't lend, set rates or hold your assets.", { exact: true })).toBeVisible();
});

for (const path of SCREENS) {
  test(`fits 390 px with no sideways scroll: ${path}`, async ({ page }) => {
    await signIn(page);
    await page.goto(path);
    await page.waitForLoadState("networkidle").catch(() => {});
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("touch targets are at least 44 px", async ({ page }) => {
  await signIn(page);
  const small: string[] = [];
  for (const path of ["/", "/send", "/cash-out", "/grow", "/me/theme", "/m/kopi-corner/t/7"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle").catch(() => {});
    const found = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>("button, a[href], [role=radio], [role=switch], input"))
        .filter((el) => {
          // Layout size, not getBoundingClientRect: entrance animations scale
          // elements for a moment, which isn't their real touch size.
          const w = el.offsetWidth, h = el.offsetHeight;
          if (w === 0 || h === 0) return false;
          // Text links inside a sentence are exempt (WCAG 2.5.8 inline exception).
          if (el.tagName === "A" && getComputedStyle(el).display === "inline") return false;
          if (el instanceof HTMLInputElement && el.type === "checkbox") return false;
          return h < 44 || w < 44;
        })
        .map((el) => `${location.pathname}: ${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30)} (${el.offsetWidth}×${el.offsetHeight})`),
    );
    small.push(...found);
  }
  expect(small).toEqual([]);
});
