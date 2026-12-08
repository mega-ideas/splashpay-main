import { test, expect, fakeApi, json } from "./fixtures/api";

// Shops on Splash (spec 5.7c). The list and the shop page read the real test
// database, which holds only the seeded demo shop "kopi-corner" (live, with
// its five-item menu). Empty, loading and error states fake /api/shops.

const KOPI = {
  slug: "kopi-corner",
  name: "Kopi Corner",
  category: "cafe",
  city: "SS2, Petaling Jaya",
  isDemo: true,
  takesOrders: true,
  foods: ["Kopi O", "Roti bakar kaya"],
};
const NASI = { slug: "nasi-hijau", name: "Nasi Hijau", category: "restaurant", city: "Bangsar, Kuala Lumpur", isDemo: false, takesOrders: true, foods: ["Nasi kerabu"] };

test("lists the shops that joined, with the real count and the demo label", async ({ page }) => {
  // Admin tests approve shops in the same database while this runs, so the
  // count isn't assumed to be 1.
  await page.goto("/shops");
  await expect(page.getByRole("heading", { name: "Shops on Splashz" })).toBeVisible();
  await expect(page.getByText(/^\d+ shops? accepts? Splashz$/)).toBeVisible();
  const shops = page.getByRole("list", { name: "Shops" });
  const kopi = shops.getByRole("link", { name: /Kopi Corner/ });
  await expect(kopi).toBeVisible();
  await expect(kopi).toContainText("Café · SS2, Petaling Jaya");
  await expect(kopi).toContainText("Order at the table");
  await expect(kopi).toContainText("Demo shop by Move Labs");
  // The test server runs in judge mode (devnet).
  await expect(kopi).toContainText("Devnet · for judges and testers");

  // Search covers the menu too.
  const search = page.getByRole("searchbox", { name: "Search shops or food" });
  await search.fill("kaya");
  await expect(kopi).toBeVisible();
  await search.fill("durian");
  await expect(page.getByText("No shops match “durian”.")).toBeVisible();
  // The count stays the true count while searching.
  await expect(page.getByText(/^\d+ shops? accepts? Splashz$/)).toBeVisible();

  await search.fill("");
  await kopi.click();
  await expect(page).toHaveURL(/\/shops\/kopi-corner$/);
});

test("don't see your favourite shop? Invite a shop shares the Splashz for business link", async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: (d: ShareData) => {
        (window as unknown as { __shared: ShareData }).__shared = d;
        return Promise.resolve();
      },
    });
  });
  await page.goto("/shops");
  await expect(page.getByRole("heading", { name: "Don't see your favourite shop?" })).toBeVisible();
  await expect(page.getByText("Send them a link. Setting up takes about 10 minutes.")).toBeVisible();
  await expect(page.getByText("For now Splashz adds shops for you")).toHaveCount(0);
  await page.getByRole("button", { name: "Invite a shop" }).click();
  await expect(page).toHaveURL(/\/shops$/);
  const shared = await page.evaluate(() => (window as unknown as { __shared?: ShareData }).__shared);
  expect(shared?.url).toBe(`${baseURL}/business`);
});

test("Invite a shop copies the link where there's no share sheet", async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: (t: string) => ((window as unknown as { __copied: string }).__copied = t, Promise.resolve()) },
    });
  });
  await page.goto("/shops");
  await page.getByRole("button", { name: "Invite a shop" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Link copied" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __copied: string }).__copied)).toBe(`${baseURL}/business`);
});

test("category chips appear only for kinds that exist", async ({ page }) => {
  await fakeApi(page, { "/api/shops": { shops: [NASI, KOPI], count: 2, near: null } });
  await page.goto("/shops");
  await expect(page.getByText("2 shops accept Splashz")).toBeVisible();
  const kinds = page.getByRole("radiogroup", { name: "Kind of shop" });
  await expect(kinds.getByRole("radio")).toHaveText(["All", "Cafés", "Restaurants"]);
  await kinds.getByRole("radio", { name: "Restaurants" }).click();
  await expect(kinds.getByRole("radio", { name: "Restaurants" })).toHaveAttribute("aria-checked", "true");
  const list = page.getByRole("list", { name: "Shops" });
  await expect(list.getByRole("link")).toHaveCount(1);
  await expect(list.getByRole("link", { name: /Nasi Hijau/ })).toBeVisible();
});

test("empty: says so honestly, no made-up shops", async ({ page }) => {
  await fakeApi(page, { "/api/shops": { shops: [], count: 0, near: null } });
  await page.goto("/shops");
  await expect(page.getByText("No shops on Splashz yet")).toBeVisible();
  await expect(page.getByRole("list", { name: "Shops" })).toHaveCount(0);
});

test("loading, then an error with a retry", async ({ page }) => {
  let calls = 0;
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  await fakeApi(page, {
    "/api/shops": async (route) => {
      calls += 1;
      if (calls === 1) {
        await gate;
        await json(route, { error: "Something went wrong on our side. No money moved." }, 500);
      } else {
        await json(route, { shops: [KOPI], count: 1, near: null });
      }
    },
  });
  await page.goto("/shops");
  await expect(page.getByText("Loading shops…")).toBeAttached();
  await expect(page.getByTestId("shop-skeleton").first()).toBeVisible();
  release();
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toContainText("Couldn't load shops");
  await expect(alert).toContainText("Something went wrong on our side. No money moved.");
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("link", { name: /Kopi Corner/ })).toBeVisible();
});

test("shop page: info, real menu in ringgit, scan the table QR", async ({ page }) => {
  await page.goto("/shops/kopi-corner");
  await expect(page.getByRole("heading", { name: "Kopi Corner", level: 1 })).toBeVisible();
  await expect(page.getByRole("note").filter({ hasText: "Demo shop by Move Labs" })).toBeVisible();
  await expect(page.getByText("Café · SS2, Petaling Jaya")).toBeVisible();

  const menu = page.getByRole("list", { name: "Kopi Corner menu" });
  await expect(menu.getByRole("listitem")).toHaveCount(5);
  await expect(menu.getByRole("listitem").first()).toContainText("Kopi O");
  await expect(menu.getByRole("listitem").first()).toContainText("RM 3.50");
  await expect(menu.getByRole("listitem").last()).toContainText("RM 8.50");

  // The page doesn't start checkout: ordering happens from the table QR.
  await expect(page.getByRole("button", { name: /pay/i })).toHaveCount(0);
  await expect(page.getByText("You order and pay at your table · pickup coming later")).toBeVisible();
  // The demo has no table to scan, so it also opens table 1's menu on this phone.
  await expect(page.getByRole("link", { name: "Open the menu" })).toHaveAttribute("href", "/m/kopi-corner/t/1");
  await page.getByRole("link", { name: "Scan the table QR" }).click();
  await expect(page).toHaveURL(/\/scan$/);
});

test("unknown or malformed shops are a 404", async ({ page }) => {
  expect((await page.goto("/shops/no-such-shop"))?.status()).toBe(404);
  expect((await page.goto("/shops/Not_A_Slug"))?.status()).toBe(404);
});

test.describe("GET /api/shops", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== "light", "API checks run once"));

  test("lists live and approved shops with the true count", async ({ request }) => {
    const r = await request.get("/api/shops");
    expect(r.status()).toBe(200);
    const body = await r.json();
    // Admin tests approve shops in the same database, so more may be listed.
    expect(body.count).toBe(body.shops.length);
    expect(body.near).toBeNull();
    expect(body.shops).toContainEqual(
      expect.objectContaining({ slug: "kopi-corner", name: "Kopi Corner", isDemo: true, takesOrders: true, category: "cafe" }),
    );
    // The list never carries wallet addresses or owner data.
    for (const shop of body.shops) expect(Object.keys(shop).sort()).toEqual(["category", "city", "foods", "isDemo", "name", "slug", "takesOrders"]);
  });

  test("near filters by town; odd input is refused", async ({ request }) => {
    expect((await (await request.get("/api/shops?near=Petaling%20Jaya")).json()).count).toBe(1);
    const none = await (await request.get("/api/shops?near=Penang")).json();
    expect(none).toEqual({ shops: [], count: 0, near: "Penang" });
    expect((await request.get("/api/shops?near=%3Cscript%3E")).status()).toBe(400);
    expect((await request.get("/api/shops?near=%25")).status()).toBe(400);
  });
});
