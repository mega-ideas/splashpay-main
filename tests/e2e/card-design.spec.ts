import type { Page, Route } from "@playwright/test";
import { test, expect, json } from "./fixtures/api";
import { throwawayWallet } from "./fixtures/keys";
import { asWallet, signInWithProof } from "./fixtures/admin";

// "Design your card" (D57, D58): five colours, an optional NFT from the
// user's own wallet, "Join the waitlist" saves the design, and the NFT leaves
// the card when it leaves the wallet. The NFT list and ownership answers are
// faked in the browser here; the DAS filtering itself (spam, unverified,
// non-image, over 20 MB) runs against a mocked DAS in tests/unit/card-nfts.

const CDN = "https://cdn.helius-rpc.com/cdn-cgi/image";
const nftId = (n: number) => `Nft${n}`.padEnd(40, "1");
const NFTS = [
  { id: nftId(1), collectionName: "Kopi Cats", cdnUri: `${CDN}/1.png`, mime: "image/png" },
  { id: nftId(2), collectionName: "Teh Tarik Club", cdnUri: `${CDN}/2.png`, mime: "image/png" },
];

// A 1×1 PNG for every CDN image: the test never reaches the network.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

async function fakeNfts(page: Page, opts: { list?: "ok" | "fail" | "empty"; left?: boolean } = {}) {
  const calls = { list: 0, check: 0 };
  await page.route(`${CDN}/**`, (r) => r.fulfill({ status: 200, contentType: "image/png", body: PNG }));
  await page.route(
    (url) => url.pathname === "/api/card/nfts",
    async (route: Route) => {
      if (new URL(route.request().url()).searchParams.get("check")) {
        calls.check++;
        return json(route, opts.left ? { nft: null, left: true } : { nft: null, left: false });
      }
      calls.list++;
      if (opts.list === "fail") return json(route, { error: "The NFT service didn't answer. Try again." }, 503);
      return json(route, { nfts: opts.list === "empty" ? [] : NFTS });
    },
  );
  return calls;
}

const card = (page: Page) => page.getByRole("img", { name: /Splashz Card concept/ }).first();

test("the card follows the theme until you pick one of five colours; the preview updates live", async ({ page }) => {
  const w = throwawayWallet();
  await signInWithProof(page, w);
  await fakeNfts(page);
  await page.goto("/card");
  await expect(card(page)).toHaveAttribute("style", /var\(--card-bg\)/);

  await page.getByRole("button", { name: "Design your card" }).click();
  const sheet = page.getByRole("dialog", { name: "Design your card" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText("Until you pick, the card follows your theme.")).toBeVisible();
  const colours = sheet.getByRole("radiogroup", { name: "Card colour" }).getByRole("radio");
  await expect(colours).toHaveText(["Clean", "Electric", "Lime", "Midnight", "Coral"]);

  const preview = sheet.getByRole("img", { name: /Splashz Card concept/ });
  const seen = new Set<string>();
  for (const c of ["Clean", "Electric", "Lime", "Midnight", "Coral"]) {
    await sheet.getByRole("radio", { name: c }).click();
    await expect(sheet.getByRole("radio", { name: c })).toHaveAttribute("aria-checked", "true");
    await expect(preview).toHaveAttribute("style", new RegExp(`var\\(--card-${c.toLowerCase()}`));
    seen.add(await preview.evaluate((el) => getComputedStyle(el).backgroundImage));
  }
  expect(seen.size).toBe(5);
  // Electric: ultramarine to violet with a magenta glow, no cyan.
  await sheet.getByRole("radio", { name: "Electric" }).click();
  const electric = await preview.evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(electric).toContain("rgb(58, 43, 255)");
  expect(electric).toContain("rgba(255, 95, 210, 0.8)");
  // The page's card hasn't changed: nothing is saved until "Join the waitlist".
  await expect(card(page)).toHaveAttribute("style", /var\(--card-bg\)/);
});

test("pick an NFT, join the waitlist, and the design survives a reload", async ({ page, request }) => {
  test.slow();
  const w = throwawayWallet();
  await signInWithProof(page, w);
  const calls = await fakeNfts(page);
  await page.goto("/card");

  await page.getByRole("button", { name: "Design your card" }).click();
  await page.getByRole("radio", { name: "Electric" }).click();
  await page.getByRole("button", { name: "Next: add an NFT" }).click();
  const sheet = page.getByRole("dialog", { name: "Add an NFT (optional)" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText("Only NFTs in your wallet. If you move it, it leaves your card.")).toBeVisible();
  const grid = sheet.getByRole("radiogroup", { name: "Your NFTs" });
  await expect(grid.getByRole("radio")).toHaveCount(3); // No NFT + two
  await expect(grid.getByRole("radio", { name: "No NFT" })).toHaveAttribute("aria-checked", "true");
  await grid.getByRole("radio", { name: "Kopi Cats, verified collection" }).click();
  await expect(sheet.getByText("Kopi Cats · Verified collection")).toBeVisible();

  // On the preview: right middle, a square 30% of the card's height.
  const preview = sheet.getByRole("img", { name: /Splashz Card concept/ });
  const img = preview.locator("img[data-card-nft]");
  await expect(img).toHaveAttribute("src", `${CDN}/1.png`);
  const [c, i] = [await preview.boundingBox(), await img.boundingBox()];
  expect(Math.abs(i!.height / c!.height - 0.3)).toBeLessThan(0.02);
  expect(Math.abs(i!.width - i!.height)).toBeLessThan(1);
  expect(i!.x).toBeGreaterThan(c!.x + c!.width / 2);
  expect(Math.abs(i!.y + i!.height / 2 - (c!.y + c!.height / 2))).toBeLessThan(2);
  // "Sample" stays; no NFT name on the card.
  await expect(preview).toHaveAccessibleName(/sample card/);
  await expect(preview).not.toContainText("Kopi Cats");

  const saved = page.waitForResponse((r) => r.url().endsWith("/api/me/prefs") && r.request().method() === "PATCH");
  await sheet.getByRole("button", { name: "Join the waitlist" }).click();
  expect((await saved).status()).toBe(200);
  await expect(page.getByRole("status").filter({ hasText: "Design saved. You're on the waitlist." })).toBeVisible();
  // Nothing is issued: the concept banner stays.
  await expect(page.getByRole("note").filter({ hasText: "Concept with sample data. Splashz Card isn't available." })).toBeVisible();
  expect(calls.list).toBe(1);

  const prefs = await (await request.get("/api/me/prefs", { headers: asWallet(w) })).json();
  expect(prefs).toMatchObject({ cardColor: "electric", cardNftAssetId: nftId(1), cardNftImageUrl: `${CDN}/1.png` });
  expect(prefs.cardWaitlistAt).toBeTruthy();

  await page.reload();
  await expect(card(page)).toHaveAttribute("style", /var\(--card-electric/);
  await expect(card(page).locator("img[data-card-nft]")).toHaveAttribute("src", `${CDN}/1.png`);
  await expect.poll(() => calls.check).toBeGreaterThan(0);
});

test("when the NFT has left the wallet, the card drops it and says so", async ({ page, request }) => {
  const w = throwawayWallet();
  const r = await request.patch("/api/me/prefs", {
    headers: asWallet(w),
    data: { cardColor: "coral", cardNftAssetId: nftId(2), cardNftImageUrl: `${CDN}/2.png`, cardWaitlist: true },
  });
  expect(r.status()).toBe(200);

  await signInWithProof(page, w);
  await fakeNfts(page, { left: true });
  await page.goto("/card");
  await expect(page.getByRole("status").filter({ hasText: "Your NFT left this wallet" })).toBeVisible();
  await expect(card(page).locator("img[data-card-nft]")).toHaveCount(0);
  await expect(card(page)).toHaveAttribute("style", /var\(--card-coral/);
});

test("if the NFT list can't load, the sheet offers colours only and still saves", async ({ page, request }) => {
  const w = throwawayWallet();
  await signInWithProof(page, w);
  const calls = await fakeNfts(page, { list: "fail" });
  await page.goto("/card");

  await page.getByRole("button", { name: "Design your card" }).click();
  await page.getByRole("radio", { name: "Lime" }).click();
  await page.getByRole("button", { name: "Next: add an NFT" }).click();
  const sheet = page.getByRole("dialog", { name: "Design your card" });
  await expect(sheet.getByRole("alert").filter({ hasText: "Couldn't load your NFTs. Try again" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Next: add an NFT" })).toHaveCount(0);
  await expect(sheet.getByRole("radio", { name: "Lime" })).toHaveAttribute("aria-checked", "true");

  await sheet.getByRole("button", { name: "Try again" }).click();
  await expect(sheet.getByRole("alert").filter({ hasText: "Couldn't load your NFTs" })).toBeVisible();
  expect(calls.list).toBe(2);

  await sheet.getByRole("button", { name: "Join the waitlist" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Design saved. You're on the waitlist." })).toBeVisible();
  const prefs = await (await request.get("/api/me/prefs", { headers: asWallet(w) })).json();
  expect(prefs).toMatchObject({ cardColor: "lime", cardNftAssetId: null });
});

test("with no NFT that fits, step 2 says why and still saves the colour", async ({ page }) => {
  const w = throwawayWallet();
  await signInWithProof(page, w);
  await fakeNfts(page, { list: "empty" });
  await page.goto("/card");
  await page.getByRole("button", { name: "Design your card" }).click();
  await page.getByRole("radio", { name: "Midnight" }).click();
  await page.getByRole("button", { name: "Next: add an NFT" }).click();
  const sheet = page.getByRole("dialog", { name: "Add an NFT (optional)" });
  await expect(sheet.getByText("None of your NFTs can go on the card. It takes still images from verified collections, with a known file size up to 20 MB.")).toBeVisible();
  await expect(sheet.getByRole("radiogroup", { name: "Your NFTs" }).getByRole("radio")).toHaveCount(1); // No NFT only
  await sheet.getByRole("button", { name: "Join the waitlist" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Design saved. You're on the waitlist." })).toBeVisible();
});

test("server: the NFT list needs a wallet proof", async ({ request }) => {
  expect((await request.get("/api/card/nfts")).status()).toBe(401);
  expect((await request.get("/api/card/nfts?check=1")).status()).toBe(401);
});

test("freeze and family cards: sample only, nothing saved", async ({ page }) => {
  await page.goto("/card");
  await expect(page.getByText("Concept with sample data. Splashz Card isn't available.")).toBeVisible();
  const freeze = page.getByRole("switch", { name: "Freeze card (sample)" });
  await expect(freeze).toHaveAttribute("aria-checked", "false");
  await freeze.click();
  await expect(freeze).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("img", { name: /sample card ending 4821, frozen/ })).toBeVisible();
  await freeze.click();
  await expect(page.getByRole("img", { name: "Splashz Card concept, sample card ending 4821" })).toBeVisible();

  const family = page.getByRole("region", { name: "Family cards" });
  await expect(family.getByText("Concept", { exact: true })).toBeVisible();
  await family.getByRole("button", { name: /Sample child A/ }).click();
  await expect(family.getByRole("list", { name: "Sample child A: sample spending" }).getByText("Bookshop")).toBeVisible();
  // Round 1: no disabled "Add a family card · coming soon" button; the sample list is all there is.
  await expect(family.getByRole("button", { name: /Add a family card/ })).toHaveCount(0);
  await expect(family.getByText(/coming soon/i)).toHaveCount(0);
});
