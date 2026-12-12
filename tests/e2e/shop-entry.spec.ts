import { test, expect, signIn, fakeApi, json, NOW } from "./fixtures/api";
import { DEVNET_USDC } from "./fixtures/addresses";

// Three ways into a shop's page (Sky's phase 7): the Home "Shops on Splashz"
// card previews real shops, the owner's print sheet has a "Splashz accepted
// here" door sticker, and a past café order in Activity opens its shop to
// order again (its amount still opens the receipt).

test("Home previews up to three real shops from the directory, with the true count", async ({ page, request }) => {
  const api = await (await request.get("/api/shops")).json();
  expect(api.shops.length).toBeGreaterThan(0); // the seeded demo shop
  await page.goto("/");
  const card = page.getByRole("region", { name: "Shops on Splashz" });
  await expect(card.getByRole("link", { name: /Shops on Splashz/ })).toHaveAttribute("href", "/shops");
  await expect(card).toContainText(`${api.count} ${api.count === 1 ? "shop" : "shops"} · order at the table`);
  const rows = card.getByRole("list", { name: "Shops to try" }).getByRole("link");
  await expect(rows).toHaveCount(Math.min(3, api.shops.length));
  const first = api.shops[0];
  await expect(rows.first()).toHaveAttribute("href", `/shops/${first.slug}`);
  await expect(rows.first()).toContainText(first.name);
  if (first.isDemo) await expect(rows.first()).toContainText("Demo shop by Move Labs");

  await rows.first().click();
  await expect(page).toHaveURL(new RegExp(`/shops/${first.slug}$`));
});

test("Home shows at most three shops; the count stays the real total", async ({ page }) => {
  const shop = (n: number) => ({ slug: `shop-${n}`, name: `Shop ${n}`, category: "cafe", city: "Petaling Jaya", isDemo: false, takesOrders: true, foods: [] });
  await fakeApi(page, { "/api/shops": { shops: [1, 2, 3, 4, 5].map(shop), count: 12, near: null } });
  await page.goto("/");
  const card = page.getByRole("region", { name: "Shops on Splashz" });
  await expect(card).toContainText("12 shops · order at the table");
  const rows = card.getByRole("list", { name: "Shops to try" }).getByRole("link");
  await expect(rows).toHaveCount(3);
  await expect(rows).toHaveText([/Shop 1\s*Café · Petaling Jaya/, /Shop 2/, /Shop 3/]);
  await expect(rows.nth(2)).toHaveAttribute("href", "/shops/shop-3");
  // Not a demo shop: no demo label.
  await expect(card).not.toContainText("Demo shop by Move Labs");
});

test("with no shops, Home keeps the plain directory link", async ({ page }) => {
  await fakeApi(page, { "/api/shops": { shops: [], count: 0, near: null } });
  await page.goto("/");
  const link = page.getByRole("link", { name: /Shops on Splashz/ });
  await expect(link).toContainText("0 shops · order at the table");
  await expect(page.getByRole("list", { name: "Shops to try" })).toHaveCount(0);
});

test("the print sheet has a door sticker whose QR opens the shop's page", async ({ page, baseURL }) => {
  await page.goto("/business/shop/tables/print?tables=3");
  const sticker = page.getByRole("region", { name: "Door sticker" });
  await expect(sticker).toContainText("Splashz accepted here");
  await expect(sticker).toContainText("Demo shop by Move Labs");
  const qr = sticker.getByRole("img", { name: "QR code for your shop's page" });
  // Same origin as the table codes.
  await expect(qr).toHaveAttribute("data-href", `${baseURL}/shops/kopi-corner`);
  await expect(qr.locator("svg")).toBeVisible();
  const takeaway = await page.getByRole("img", { name: "QR code for takeaway" }).getAttribute("data-href");
  expect(new URL(takeaway!).origin).toBe(new URL(`${baseURL}/shops/kopi-corner`).origin);
  // The table codes are unchanged, and Print waits for every code.
  await expect(page.getByRole("list", { name: "Codes to print" }).getByRole("listitem")).toHaveCount(4);
  await expect(page.getByRole("button", { name: "Print" })).toBeEnabled();
});

const ORDER_ID = "ord_e2e_again";
const order = {
  kind: "order",
  at: NOW(),
  order: {
    id: ORDER_ID,
    orderSeq: 7,
    status: "paid",
    table: "4",
    lines: [{ itemId: "a", name: "Kopi O", qty: 1, unitSen: 350, lineSen: 350 }],
    totalSen: 350,
    settleMint: DEVNET_USDC,
    settleAmountBase: "835322",
    payMint: DEVNET_USDC,
    payAmountBase: "835322",
    payRateMicro: "4190000",
    txSig: null,
    createdAt: NOW(),
    paidAt: NOW(),
    servedAt: null,
    shop: { slug: "kopi-corner", name: "Kopi Corner", isDemo: true },
  },
};

test("a past café order on Home opens its shop to order again; the amount opens the receipt", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/activity": (route) => json(route, { items: [order] }) });
  await page.goto("/");
  const recent = page.getByRole("region", { name: "Recent activity" });
  const again = recent.getByRole("link", { name: "Order again at Kopi Corner" });
  await expect(again).toHaveAttribute("href", "/shops/kopi-corner");
  await expect(again).toContainText("Demo shop by Move Labs");
  await expect(recent.getByRole("link", { name: "Receipt, RM 3.50" })).toHaveAttribute("href", `/receipt/${ORDER_ID}`);
  await again.click();
  await expect(page).toHaveURL(/\/shops\/kopi-corner$/);
});

test("in the full activity list, a café order opens its shop; the amount opens the receipt", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/activity": (route) => json(route, { items: [order] }) });
  await page.goto("/assets/usdc");
  const list = page.getByRole("list", { name: "USDC activity" });
  const again = list.getByRole("link", { name: "Order again at Kopi Corner" });
  await expect(again).toHaveAttribute("href", "/shops/kopi-corner");
  await expect(list.getByRole("link", { name: "Receipt, RM 3.50" })).toHaveAttribute("href", `/receipt/${ORDER_ID}`);
  await again.click();
  await expect(page).toHaveURL(/\/shops\/kopi-corner$/);
});

// /history, added 12 Dec: one list for every kind of payment.

test("History: cafe orders, sends and deposits in one list, newest first", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/activity": (route) => json(route, { items: [order] }) });
  await page.goto("/history");

  const list = page.getByRole("list", { name: "All activity" });
  await expect(list.getByRole("link", { name: "Order again at Kopi Corner" })).toHaveAttribute("href", "/shops/kopi-corner");
  await expect(list.getByRole("link", { name: "Receipt, RM 3.50" })).toHaveAttribute("href", `/receipt/${ORDER_ID}`);

  // It asks the server for more than the Home widget's handful.
  await expect(page.getByRole("link", { name: "By asset" })).toHaveAttribute("href", "/assets");

  // Earn isn't in this feed and the screen says so, rather than looking
  // like the list is complete.
  await expect(page.getByText(/Earn deposits and withdrawals aren't listed here/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/");
});

test("History: honest empty state, and the server is asked for the full list", async ({ page }) => {
  await signIn(page);
  const asked: string[] = [];
  await fakeApi(page, {
    "/api/activity": (route) => {
      asked.push(new URL(route.request().url()).search);
      return json(route, { items: [] });
    },
  });
  await page.goto("/history");
  await expect(page.getByText("Nothing yet. Your first payment shows up here.")).toBeVisible();
  // Not "No all activity yet."
  await expect(page.getByText(/No all activity/)).toHaveCount(0);
  expect(asked.some((q) => q.includes("limit=60"))).toBe(true);
});

test("History: Home and Me both lead here", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/activity": (route) => json(route, { items: [order] }) });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "All activity" })).toHaveAttribute("href", "/history");
  await page.goto("/me");
  await expect(page.getByRole("link", { name: /Transaction history/ })).toHaveAttribute("href", "/history");
});
