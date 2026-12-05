import type { APIRequestContext } from "@playwright/test";
import { test, expect } from "./fixtures/api";
import { throwawayWallet } from "./fixtures/keys";
import { asWallet, e2eAdmin, serverKnowsAdmin, signInWithProof } from "./fixtures/admin";

// The admin area (admin.splashz.xyz): owners apply, a Splash admin approves.
// Runs against the real server and test database. The admin is a throwaway
// key made for this run (fixtures/admin.ts); owners are throwaway keys too.
// Wallet-proof message signatures only: no money and no real keys anywhere.

const admin = e2eAdmin();

test.beforeEach(async ({ request }) => {
  // A server reused from an earlier local run has another run's ADMIN_WALLETS.
  if (!process.env.CI) test.skip(!(await serverKnowsAdmin(request)), "Test server was started without this run's ADMIN_WALLETS (stop it and rerun).");
});

let n = 0;
async function apply(request: APIRequestContext, over: Record<string, unknown> = {}) {
  const owner = throwawayWallet();
  const name = `Kedai Ujian ${Date.now().toString(36)} ${++n}`;
  const r = await request.post("/api/business/shop", {
    headers: asWallet(owner),
    data: {
      name,
      category: "restaurant",
      city: "Bangsar, Kuala Lumpur",
      ssmNo: "202401012345",
      settlementWallet: owner.address,
      menu: [
        { name: "Nasi goreng", description: "Fried rice", priceMyrSen: 900 },
        { name: "Teh o ais", priceMyrSen: 300 },
      ],
      ...over,
    },
  });
  expect(r.status(), await r.text()).toBe(201);
  const { application } = (await r.json()) as { application: { id: string; slug: string; status: string; name: string } };
  return { owner, application };
}

test.describe("admin API", () => {
  test("needs a wallet proof (401) from a wallet on ADMIN_WALLETS (403)", async ({ request }) => {
    expect((await request.get("/api/admin/shops")).status()).toBe(401);
    expect((await request.get("/api/admin/shops", { headers: { "x-wallet-proof": "garbage" } })).status()).toBe(401);
    const stranger = throwawayWallet();
    const r = await request.get("/api/admin/shops", { headers: asWallet(stranger) });
    expect(r.status()).toBe(403);
    expect((await r.json()).error).toBe("This wallet isn't a Splash admin.");
    // Every admin route, not just the list.
    expect((await request.post("/api/admin/shops/shop_demo_kopi_corner", { headers: asWallet(stranger), data: { action: "approve" } })).status()).toBe(403);
    expect((await request.get("/api/admin/shops/shop_demo_kopi_corner/onchain", { headers: asWallet(stranger) })).status()).toBe(403);
    expect((await request.get("/api/admin/shops", { headers: asWallet(admin) })).status()).toBe(200);
  });

  test("apply → listed as an application → approve → in Shops on Splash", async ({ request }) => {
    const { owner, application } = await apply(request);
    expect(application.status).toBe("pending");

    // Not listed while pending.
    const before = (await (await request.get("/api/shops")).json()) as { shops: Array<{ slug: string }> };
    expect(before.shops.map((s) => s.slug)).not.toContain(application.slug);

    const list = (await (await request.get("/api/admin/shops", { headers: asWallet(admin) })).json()) as {
      admin: string;
      shops: Array<{ id: string; status: string; ownerWallet: string | null }>;
    };
    expect(list.admin).toBe(admin.address);
    const row = list.shops.find((s) => s.id === application.id)!;
    expect(row).toMatchObject({ status: "pending", ownerWallet: owner.address });
    // Applications come first.
    const firstNonPending = list.shops.findIndex((s) => s.status !== "pending");
    expect(list.shops.findIndex((s) => s.id === application.id)).toBeLessThan(firstNonPending === -1 ? Infinity : firstNonPending);

    const detail = await (await request.get(`/api/admin/shops/${application.id}`, { headers: asWallet(admin) })).json();
    expect(detail).toMatchObject({
      name: application.name,
      ssmNo: "202401012345",
      settlementWallet: owner.address,
      settlementProof: { kind: "owner-splash-wallet" },
      actions: ["approve", "delete"],
    });
    expect(detail.menu.map((m: { name: string; priceMyrSen: number }) => [m.name, m.priceMyrSen])).toEqual([
      ["Nasi goreng", 900],
      ["Teh o ais", 300],
    ]);

    const approved = await request.post(`/api/admin/shops/${application.id}`, { headers: asWallet(admin), data: { action: "approve" } });
    expect(approved.status()).toBe(200);
    expect(await approved.json()).toMatchObject({ status: "approved", approvedBy: admin.address, takesOrders: false });

    const after = (await (await request.get("/api/shops")).json()) as { shops: Array<{ slug: string; takesOrders: boolean }> };
    expect(after.shops.find((s) => s.slug === application.slug)).toMatchObject({ takesOrders: false });

    // The owner sees it, and can't change an approved shop.
    const mine = await (await request.get("/api/business/shop", { headers: asWallet(owner) })).json();
    expect(mine.application).toMatchObject({ id: application.id, status: "approved" });
    const edit = await request.post("/api/business/shop", {
      headers: asWallet(owner),
      data: { name: "Renamed", category: "cafe", city: "PJ", settlementWallet: owner.address, menu: [{ name: "Kopi", priceMyrSen: 300 }] },
    });
    expect(edit.status()).toBe(409);

    // Approving twice, or going live before it's registered on-chain, is refused.
    expect((await request.post(`/api/admin/shops/${application.id}`, { headers: asWallet(admin), data: { action: "approve" } })).status()).toBe(409);
    const live = await request.post(`/api/admin/shops/${application.id}`, { headers: asWallet(admin), data: { action: "golive" } });
    expect([409, 503]).toContain(live.status());
  });

  test("delete a pending application; unknown actions and ids are refused", async ({ request }) => {
    const { application } = await apply(request);
    expect((await request.post(`/api/admin/shops/${application.id}`, { headers: asWallet(admin), data: { action: "launch" } })).status()).toBe(400);
    expect((await request.get("/api/admin/shops/shop_nope_nope", { headers: asWallet(admin) })).status()).toBe(404);
    const del = await request.post(`/api/admin/shops/${application.id}`, { headers: asWallet(admin), data: { action: "delete" } });
    expect(del.status()).toBe(200);
    expect(await del.json()).toEqual({ deleted: true });
    expect((await request.get(`/api/admin/shops/${application.id}`, { headers: asWallet(admin) })).status()).toBe(404);
  });
});

test.describe("admin host", () => {
  test("/admin answers 404 on a public host that isn't the admin host", async ({ request }) => {
    for (const path of ["/admin", "/api/admin/shops"]) {
      const r = await request.get(path, { headers: { host: "splashz.xyz" } });
      expect(r.status(), path).toBe(404);
    }
    // The rest of the app is unaffected on that host.
    expect((await request.get("/business", { headers: { host: "splashz.xyz" } })).status()).toBe(200);
  });

  test("the admin host serves the admin area at its root", async ({ request }) => {
    const r = await request.get("/", { headers: { host: "admin.splashz.xyz" } });
    expect(r.status()).toBe(200);
    expect(await r.text()).toContain("Splash admin");
  });

  test("on localhost /admin stays reachable for development", async ({ request }) => {
    expect((await request.get("/admin")).status()).toBe(200);
  });
});

test.describe("admin screens", () => {
  test("signed out: asks for the admin wallet", async ({ page }) => {
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Shops", level: 1 })).toBeVisible();
    await expect(page.getByText("Sign in with your admin wallet")).toBeVisible();
  });

  test("a wallet that isn't an admin is told so", async ({ page }) => {
    const stranger = throwawayWallet();
    await signInWithProof(page, stranger);
    await page.goto("/admin");
    await expect(page.getByText("This wallet isn't a Splash admin")).toBeVisible();
    await expect(page.getByText(stranger.address)).toBeVisible();
  });

  test("review an application and approve it", async ({ page, request }) => {
    const { application, owner } = await apply(request);
    await signInWithProof(page, admin);
    await page.goto("/admin");
    const apps = page.getByRole("list", { name: "Applications" });
    await apps.getByRole("link", { name: new RegExp(application.name) }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/shops/${application.id}$`));

    await expect(page.getByRole("heading", { name: application.name })).toBeVisible();
    const sent = page.getByRole("definition").filter({ hasText: owner.address }).first();
    await expect(sent).toBeVisible();
    await expect(page.locator(`a[href*="solscan.io/account/${owner.address}"]`).first()).toBeVisible();
    await expect(page.getByText("The owner's own Splash wallet (proven by signature)")).toBeVisible();
    await expect(page.getByRole("list", { name: "Menu" }).getByRole("listitem")).toHaveCount(2);
    await expect(page.getByRole("button", { name: "Reject" })).toBeDisabled();

    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByText("Approved", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "On-chain (splash_pay program)" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Go live: take payments" })).toBeDisabled();

    const shops = (await (await request.get("/api/shops")).json()) as { shops: Array<{ slug: string }> };
    expect(shops.shops.map((s) => s.slug)).toContain(application.slug);
  });
});
