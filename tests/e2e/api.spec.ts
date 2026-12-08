import { test, expect } from "@playwright/test";
import { E2E_WALLET } from "./fixtures/addresses";
import { throwawayWallet, walletProof } from "./fixtures/keys";

// The real server, no fakes: the guards that don't need the network.
// Runs once (the light project); the theme doesn't matter here.
test.beforeEach(({}, info) => test.skip(info.project.name !== "light", "API checks run once"));

test("creating an order needs the paying wallet's signature", async ({ request }) => {
  const r = await request.post("/api/orders", {
    data: { shop: "kopi-corner", table: "7", payer: E2E_WALLET, items: [{ id: "shop_demo_kopi_corner_item_1", qty: 1 }] },
  });
  expect(r.status()).toBe(401);
  const other = throwawayWallet();
  const r2 = await request.post("/api/orders", {
    data: { shop: "kopi-corner", table: "7", payer: E2E_WALLET, items: [{ id: "shop_demo_kopi_corner_item_1", qty: 1 }] },
    headers: { "x-wallet-proof": walletProof(other) },
  });
  expect(r2.status()).toBe(403);
});

test("without the program id, checkout refuses honestly", async ({ request }) => {
  const w = throwawayWallet();
  const r = await request.post("/api/orders", {
    data: { shop: "kopi-corner", table: "7", payer: w.address, items: [{ id: "shop_demo_kopi_corner_item_1", qty: 1 }] },
    headers: { "x-wallet-proof": walletProof(w) },
  });
  expect(r.status()).toBe(503);
  expect((await r.json()).error).toContain("NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID");
});

test("checkout rejects malformed orders", async ({ request }) => {
  const r = await request.post("/api/orders", { data: { shop: "kopi-corner", table: "7", payer: "not-an-address", items: [] } });
  expect(r.status()).toBe(400);
});

test("claiming a handle needs a wallet signature", async ({ request }) => {
  const r = await request.post("/api/me/handle", { data: { handle: "sky_e2e" } });
  expect(r.status()).toBe(401);
  expect((await r.json()).error).toBe("Please confirm it's your wallet first.");
});

test("a forged wallet proof is refused", async ({ request }) => {
  const forged = Buffer.from(JSON.stringify({ wallet: E2E_WALLET, issuedAt: new Date().toISOString(), signature: Buffer.alloc(64).toString("base64") })).toString("base64");
  const r = await request.post("/api/me/handle", { data: { handle: "sky_e2e" }, headers: { "x-wallet-proof": forged } });
  expect(r.status()).toBe(401);
});

test("changing your display name needs a wallet signature", async ({ request }) => {
  const r = await request.patch("/api/me", { data: { displayName: "Sky" } });
  expect(r.status()).toBe(401);
  expect((await r.json()).error).toBe("Please confirm it's your wallet first.");
});

test("saved exchange addresses need a wallet signature", async ({ request }) => {
  expect((await request.get("/api/cash-out/accounts")).status()).toBe(401);
  expect((await request.post("/api/cash-out/build", { data: {} })).status()).toBeGreaterThanOrEqual(400);
});

test("an unclaimed handle is not found", async ({ request }) => {
  const r = await request.get("/api/handles/nobody_here");
  expect(r.status()).toBe(404);
  expect((await r.json()).error).toBe("No Splashz user with that handle.");
});

test("security headers are set", async ({ request }) => {
  const r = await request.get("/");
  const h = r.headers();
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["permissions-policy"]).toContain("camera=(self)");
  expect(h["x-powered-by"]).toBeUndefined();
});
