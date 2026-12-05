import type { APIRequestContext } from "@playwright/test";
import { test, expect } from "./fixtures/api";
import { throwawayWallet } from "./fixtures/keys";
import { asWallet, e2eAdmin, serverKnowsAdmin, signInWithProof } from "./fixtures/admin";

// Splash for business and owner set-up. An owner signs in, fills in the shop,
// its menu and where takings go, and sends it for approval; a Splash admin
// approves it (admin.spec.ts). No personal ID is collected anywhere.
// Owners are throwaway keys that only sign the wallet-proof message.

const NOTE = "A Splash admin approves every shop before it takes payments";

const WALK = [
  { path: "/business/shop/start", title: "Set up your shop", next: "Start", step: null },
  { path: "/business/shop/details", title: "Shop details", next: "Continue to verification", step: "Step 1 of 4" },
  { path: "/business/shop/verify", title: "Verify your business", next: "Build your menu", step: "Step 2 of 4" },
  { path: "/business/shop/menu-photo", title: "Menu from a photo", next: "Table QR codes", step: "Step 3 of 4" },
  { path: "/business/shop/tables", title: "Table QR codes", next: "Finish", step: "Step 4 of 4" },
  { path: "/business/shop/ready", title: "Your shop", next: "Done", step: null },
] as const;

test("Splash for business: set up a shop, B2B link-out, Treasury coming soon", async ({ page }) => {
  await page.goto("/business");
  await expect(page.getByRole("heading", { name: "Splash for business", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Get paid as a shop" })).toBeVisible();
  await expect(page.getByRole("note").filter({ hasText: NOTE })).toBeVisible();
  await expect(page.getByText("Global, with Southeast Asia first")).toBeVisible();

  await expect(page.getByRole("heading", { name: "Splash B2B" })).toBeVisible();
  const open = page.getByRole("link", { name: "Open desktop" });
  await expect(open).toHaveAttribute("href", "https://splashz.xyz");
  await expect(open).toHaveAttribute("target", "_blank");
  await expect(page.getByRole("link", { name: "Email link" })).toHaveAttribute("href", /^mailto:\?subject=Splash%20B2B/);

  await expect(page.getByRole("heading", { name: "Splashz Treasury by Move Labs" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Verify business" })).toBeDisabled();

  await expect(page.getByRole("link", { name: "Check my application" })).toHaveAttribute("href", "/business/shop/ready");
  await page.getByRole("link", { name: "Set up your shop" }).click();
  await expect(page).toHaveURL(/\/business\/shop\/start$/);
});

test("signed out: the steps can be looked through, each asks to sign in, nothing is sent", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET") sent.push(`${r.method()} ${r.url()}`);
  });

  await page.goto(WALK[0].path);
  for (const [i, s] of WALK.entries()) {
    await expect(page).toHaveURL(new RegExp(`${s.path}$`));
    await expect(page.getByRole("heading", { name: s.title, level: 1 })).toBeVisible();
    await expect(page.getByRole("note").filter({ hasText: NOTE })).toBeVisible();
    if (s.step) await expect(page.getByText(s.step, { exact: true })).toBeVisible();
    if (["details", "menu-photo", "tables", "ready"].some((p) => s.path.endsWith(p))) {
      await expect(page.getByText("Sign in to set up your shop")).toBeVisible();
    }
    const nav = page.getByRole("navigation", { name: "Set-up steps" });
    await nav.getByRole("link", { name: s.next, exact: true }).click();
    if (i === WALK.length - 1) await expect(page).toHaveURL(/\/business$/);
  }

  await page.goto("/business/shop/ready");
  for (const s of [...WALK].reverse().slice(1)) {
    await page.getByRole("navigation", { name: "Set-up steps" }).getByRole("link", { name: "Back", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${s.path}$`));
  }
  await page.getByRole("navigation", { name: "Set-up steps" }).getByRole("link", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/business$/);

  expect(sent).toEqual([]);
});

test("verify: no documents or personal ID are taken; only the Splash review is in place", async ({ page }) => {
  for (const path of ["/business/shop/details", "/business/shop/verify", "/business/shop/menu-photo"]) {
    await page.goto(path);
    await expect(page.locator('input[type="file"]')).toHaveCount(0);
  }
  await page.goto("/business/shop/verify");
  await expect(page.getByText("Nothing is uploaded on this screen", { exact: false })).toBeVisible();
  const checks = page.getByRole("list", { name: "Checks" });
  await expect(checks.getByRole("listitem").filter({ hasText: "Splash review" })).toContainText("In place");
  await expect(checks.getByRole("listitem").filter({ hasText: "Business documents" })).toContainText("Coming soon");
  await expect(checks.getByRole("listitem").filter({ hasText: "Owner identity" })).toContainText("Coming soon");
});

test("menu from a photo: the camera is off; the example is the labelled demo menu", async ({ page }) => {
  await page.goto("/business/shop/menu-photo");
  await expect(page.getByRole("button", { name: "Take a photo" })).toBeDisabled();
  await expect(page.getByText("Example: the menu of Demo shop by Move Labs")).toBeVisible();
  const example = page.getByRole("list", { name: "Example menu" });
  await expect(example.getByRole("listitem")).toHaveCount(5);
  await expect(example.getByRole("listitem").first()).toContainText("RM 3.50");
});

test("table QR codes: before your shop is live, the example is the demo shop's real table links", async ({ page, baseURL }) => {
  await page.goto("/business/shop/tables");
  const codes = page.getByRole("list", { name: "Table QR codes" });
  await expect(codes.getByRole("listitem")).toHaveCount(8);
  const first = codes.getByRole("img", { name: "QR code for table 1" });
  await expect(first).toHaveAttribute("data-href", `${baseURL}/m/kopi-corner/t/1`);
  await expect(first.locator("svg")).toBeVisible();

  await page.getByRole("button", { name: "One table more" }).click();
  await expect(codes.getByRole("listitem")).toHaveCount(9);
  await expect(codes.getByRole("img", { name: "QR code for table 9" }).locator("svg")).toBeVisible();
  await page.getByRole("button", { name: "One table fewer" }).click();
  await page.getByRole("button", { name: "One table fewer" }).click();
  await expect(codes.getByRole("listitem")).toHaveCount(7);
  await expect(page.getByRole("button", { name: "Download 8 codes to print" })).toBeDisabled();
});

test("signed in: the wallet is confirmed once; the watch-only test wallet can't sign", async ({ page }) => {
  const owner = throwawayWallet();
  await page.addInitScript((a) => {
    (window as unknown as Record<string, unknown>).__SPLASH_WATCH_WALLET__ = a;
  }, owner.address);
  await page.goto("/business/shop/details");
  await expect(page.getByText("Confirm it's your wallet")).toBeVisible();
  await page.getByRole("button", { name: "Confirm with a signature" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("watch-only test wallet");
});

test("an owner applies: details, menu, send for approval, then waits for a Splash admin", async ({ page, request }) => {
  const owner = throwawayWallet();
  const name = `Warung Ujian ${Date.now().toString(36)}`;
  await signInWithProof(page, owner);

  // Step 1: details. Continue waits for a name and an area.
  await page.goto("/business/shop/details");
  const next = page.getByRole("navigation", { name: "Set-up steps" });
  await expect(next.getByRole("button", { name: "Continue to verification" })).toBeDisabled();
  await page.getByRole("textbox", { name: "Shop name" }).fill(name);
  await page.getByRole("radiogroup", { name: "Type" }).getByRole("radio", { name: "Restaurant" }).click();
  await expect(page.getByRole("radio", { name: "Restaurant" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("textbox", { name: "Area" }).fill("Bangsar, Kuala Lumpur");
  await page.getByRole("textbox", { name: /SSM registration number/ }).fill("202401012345");
  // Takings go to the owner's own Splash wallet unless they pick a linked one.
  const takings = page.getByRole("radiogroup", { name: "Where takings go" });
  await expect(takings.getByRole("radio", { name: /Your Splash wallet/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("link", { name: "Link another wallet" })).toHaveAttribute("href", "/add/link");
  await next.getByRole("link", { name: "Continue to verification" }).click();

  await expect(page).toHaveURL(/\/business\/shop\/verify$/);
  await page.getByRole("navigation", { name: "Set-up steps" }).getByRole("link", { name: "Build your menu" }).click();

  // Step 3: menu, typed in. Prices in ringgit, saved as sen.
  await expect(page).toHaveURL(/\/business\/shop\/menu-photo$/);
  await expect(page.getByRole("navigation", { name: "Set-up steps" }).getByRole("button", { name: "Table QR codes" })).toBeDisabled();
  await page.getByRole("textbox", { name: "Item name" }).fill("Nasi lemak");
  await page.getByRole("textbox", { name: /Description/ }).fill("Coconut rice, sambal");
  await page.getByRole("textbox", { name: "Price (RM)" }).fill("8.50");
  await page.getByRole("button", { name: "Add to menu" }).click();
  await page.getByRole("textbox", { name: "Item name" }).fill("Teh tarik");
  await page.getByRole("textbox", { name: "Price (RM)" }).fill("3.5");
  await page.getByRole("button", { name: "Add to menu" }).click();
  // A price that isn't money is refused.
  await page.getByRole("textbox", { name: "Item name" }).fill("Kuih");
  await page.getByRole("textbox", { name: "Price (RM)" }).fill("abc");
  await page.getByRole("button", { name: "Add to menu" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Type the price in ringgit, e.g. 3.50.");
  const menu = page.getByRole("list", { name: "Your menu" });
  await expect(menu.getByRole("listitem")).toHaveCount(2);
  await expect(menu.getByRole("listitem").first()).toContainText("RM 8.50");
  await page.getByRole("navigation", { name: "Set-up steps" }).getByRole("link", { name: "Table QR codes" }).click();

  // Step 4: send for approval.
  await expect(page).toHaveURL(/\/business\/shop\/tables$/);
  await page.getByRole("button", { name: "Send for approval" }).click();

  await expect(page).toHaveURL(/\/business\/shop\/ready$/);
  await expect(page.getByRole("heading", { name: "Waiting for approval" })).toBeVisible();
  const summary = page.getByRole("definition");
  await expect(summary.filter({ hasText: name })).toBeVisible();
  await expect(summary.filter({ hasText: "202401012345" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Menu you sent" }).getByRole("listitem")).toHaveCount(2);
  await expect(page.getByText("Splash never holds your money. Shops are paid straight to their own wallet.")).toBeVisible();

  // What the server stored: integer sen, the owner's own wallet, pending.
  const mine = await (await request.get("/api/business/shop", { headers: asWallet(owner) })).json();
  expect(mine.application).toMatchObject({ name, category: "restaurant", status: "pending", settlementWallet: owner.address, ssmNo: "202401012345" });
  expect(mine.application.menu).toEqual([
    { name: "Nasi lemak", description: "Coconut rice, sambal", priceMyrSen: 850 },
    { name: "Teh tarik", description: "", priceMyrSen: 350 },
  ]);

  // A Splash admin approves it: the owner sees Approved.
  if (await serverKnowsAdmin(request)) {
    const r = await request.post(`/api/admin/shops/${mine.application.id}`, { headers: asWallet(e2eAdmin()), data: { action: "approve" } });
    expect(r.status()).toBe(200);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Approved" })).toBeVisible();
    await page.goto("/business/shop/details");
    await expect(page.getByText("Your shop is approved, so its details are locked.")).toBeVisible();
  }
});

async function linkPhantom(request: APIRequestContext, account: ReturnType<typeof throwawayWallet>) {
  const linked = throwawayWallet();
  const code = (await (await request.post("/api/wallets/link", { headers: asWallet(account) })).json()).code as string;
  const issuedAt = new Date().toISOString();
  const message = `Link ${linked.address} to Splash account ${account.address} · nonce ${code} · ${issuedAt}\nSigning proves this wallet is yours. It can't move money.`;
  const r = await request.post(`/api/wallets/link/${code}`, {
    data: { address: linked.address, issuedAt, signature: linked.signText(message), kind: "phantom" },
  });
  expect(r.status(), await r.text()).toBe(200);
  return linked;
}

test("takings can go to a wallet the owner linked by signing, never to a typed-in address", async ({ page, request }) => {
  const owner = throwawayWallet();
  const phantom = await linkPhantom(request, owner);
  const base = { name: `Bakeri Ujian ${Date.now().toString(36)}`, category: "bakery", city: "Ipoh", menu: [{ name: "Roti", priceMyrSen: 250 }] };

  const stranger = throwawayWallet();
  const refused = await request.post("/api/business/shop", { headers: asWallet(owner), data: { ...base, settlementWallet: stranger.address } });
  expect(refused.status()).toBe(400);
  expect((await refused.json()).error).toMatch(/own Splash wallet or a wallet you've linked/);

  // The linked wallet is offered on the details screen.
  await signInWithProof(page, owner);
  await page.goto("/business/shop/details");
  const takings = page.getByRole("radiogroup", { name: "Where takings go" });
  const linkedOption = takings.getByRole("radio", { name: /Phantom \(linked\)/ });
  await expect(linkedOption).toContainText(`${phantom.address.slice(0, 4)}…${phantom.address.slice(-4)}`);
  await linkedOption.click();
  await expect(linkedOption).toHaveAttribute("aria-checked", "true");

  const ok = await request.post("/api/business/shop", { headers: asWallet(owner), data: { ...base, settlementWallet: phantom.address } });
  expect(ok.status()).toBe(201);
  expect((await ok.json()).application).toMatchObject({ settlementWallet: phantom.address, status: "pending" });
});

test("the application API needs a wallet proof and refuses bad input", async ({ request }) => {
  expect((await request.get("/api/business/shop")).status()).toBe(401);
  const owner = throwawayWallet();
  const bad = await request.post("/api/business/shop", {
    headers: asWallet(owner),
    data: { name: "Kopi", category: "cafe", city: "PJ", settlementWallet: owner.address, menu: [{ name: "Kopi", priceMyrSen: 3.5 }] },
  });
  expect(bad.status()).toBe(400);
  expect((await bad.json()).error).toContain("Prices are whole sen");
  const id = await request.post("/api/business/shop", {
    headers: asWallet(owner),
    data: { name: "Kopi", category: "cafe", city: "PJ", settlementWallet: owner.address, menu: [{ name: "Kopi", priceMyrSen: 350 }], mykad: "900101-14-5555" },
  });
  expect(id.status()).toBe(400);
});
