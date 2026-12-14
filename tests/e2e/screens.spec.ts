import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Page } from "@playwright/test";
import { test, expect, signIn, signInWithCachedProof, fakeApi, json, MYR_PER_USDC, NOW } from "./fixtures/api";
import { E2E_WALLET } from "./fixtures/addresses";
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

  // Home as a judge first meets it: signed in, nothing in the wallet yet.
  // This is the state the redesign was for, so it is the one worth seeing.
  test("home: empty wallet", async ({ page }, info) => {
    await signIn(page);
    await fakeApi(page, {
      "/api/balances": {
        owner: E2E_WALLET,
        tokens: [],
        totalSen: "0",
        myrPerUsdc: MYR_PER_USDC,
        priceAsOf: NOW(),
        priceStale: false,
      },
    });
    await page.goto("/");
    await settle(page);
    const dir = OUT(info.project.name);
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: path.join(dir, "home-empty.png") });
  });

  // Round 1: Me with the "What's next" sheet open, and the Pay and Trade navs at
  // 320 px (iPhone 15 with Display Zoom), the narrowest width we support.
  test("me: What's next sheet", async ({ page }, info) => {
    await signIn(page);
    await page.goto("/me");
    await settle(page);
    await page.getByRole("button", { name: "What's next" }).click();
    await expect(page.getByRole("dialog", { name: "What's next" })).toBeVisible();
    await page.waitForTimeout(400);
    const dir = OUT(info.project.name);
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: path.join(dir, "me-whats-next.png") });
  });

  // The payment QR, for a wallet that isn't this phone: the code has to stay
  // dark-on-white and readable in both themes, so it's worth looking at.
  test("cafe: pay with QR sheet", async ({ page }, info) => {
    await signInWithCachedProof(page);
    await fakeApi(page, {
      "/api/orders/quote": (route) => json(route, review(1250, [{ itemId: "a", name: "Kopi O", qty: 1, unitSen: 350 }])),
      "/api/orders": (route) => json(route, checkout(1250), 201),
      "/api/orders/ord_e2e_1/verify": (route) => json(route, { status: "pending", order: { id: "ord_e2e_1" } }),
    });
    await page.goto("/m/kopi-corner/t/7");
    await page.getByRole("button", { name: "Add Kopi O" }).click();
    await page.getByRole("button", { name: "Pay with Splashz" }).click();
    await page.getByRole("button", { name: "Pay with QR instead" }).click();
    await expect(page.getByRole("dialog", { name: "Pay with QR" })).toBeVisible();
    await settle(page);
    const dir = OUT(info.project.name);
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: path.join(dir, "cafe-pay-qr.png") });
  });

  test("nav at 320 px: Pay and Trade", async ({ page }, info) => {
    await page.setViewportSize({ width: 320, height: 693 });
    await signIn(page);
    const dir = OUT(info.project.name);
    mkdirSync(dir, { recursive: true });
    await page.goto("/");
    await settle(page);
    await page.screenshot({ path: path.join(dir, "nav-320-pay.png") });
    await page.goto("/trade");
    await settle(page);
    await page.screenshot({ path: path.join(dir, "nav-320-trade.png") });
  });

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

  // "Design your card" (D57, D58): the colour step and the NFT step, with
  // made-up NFT art served in the browser.
  test("card: design your card", async ({ page }, info) => {
    await signInWithCachedProof(page);
    const art = (a: string, b: string) =>
      `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/><circle cx="100" cy="90" r="44" fill="#fff" opacity=".85"/></svg>`;
    const colours = [["#f59e0b", "#7c3aed"], ["#10b981", "#1e3a8a"], ["#ef4444", "#f97316"], ["#0ea5e9", "#a855f7"]];
    await page.route("https://cdn.helius-rpc.com/cdn-cgi/image/**", (r) => {
      const n = Number(new URL(r.request().url()).pathname.replace(/\D/g, "")) || 1;
      const [a, b] = colours[(n - 1) % colours.length]!;
      return r.fulfill({ status: 200, contentType: "image/svg+xml", body: art(a!, b!) });
    });
    await fakeApi(page, {
      "/api/card/nfts": (route) =>
        json(route, {
          nfts: [1, 2, 3, 4].map((n) => ({ id: `Nft${n}`.padEnd(40, "1"), collectionName: `Sample collection ${n}`, cdnUri: `https://cdn.helius-rpc.com/cdn-cgi/image/${n}.png`, mime: "image/png" })),
        }),
      "/api/me/prefs": (route) =>
        json(route, { theme: "clean", appearance: "system", floatingZeke: false, cardColor: null, cardNftAssetId: null, cardNftImageUrl: null, cardNftCheckedAt: null, cardWaitlistAt: null }),
    });
    const dir = OUT(info.project.name);
    mkdirSync(dir, { recursive: true });
    await page.goto("/card");
    await settle(page);
    await page.getByRole("button", { name: "Design your card" }).click();
    await page.getByRole("radio", { name: "Electric" }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(dir, "card-design-colour.png") });
    await page.getByRole("button", { name: "Next: add an NFT" }).click();
    await page.getByRole("radio", { name: "Sample collection 1, verified collection" }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(dir, "card-design-nft.png") });
  });

  // The owner's print sheet: "Splashz accepted here" door sticker, then table codes.
  test("print: door sticker and table codes", async ({ page }, info) => {
    await page.goto("/business/shop/tables/print?tables=3");
    await expect(page.getByRole("region", { name: "Door sticker" }).locator("svg")).toBeVisible();
    await settle(page);
    const dir = OUT(info.project.name);
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: path.join(dir, "print-codes.png"), fullPage: true });
  });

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
