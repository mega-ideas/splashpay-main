import type { Page } from "@playwright/test";
import { test, expect, signIn } from "./fixtures/api";
import { throwawayWallet, walletProof } from "./fixtures/keys";

// Link your own wallet (spec 5.3). The Phantom half runs against the real
// server and database: a throwaway account key asks for a one-time code, and
// a fake Phantom (a throwaway key in the test process) signs the link message.
// Message signatures only; no money and no real keys anywhere.

async function fakePhantom(page: Page, wallet: ReturnType<typeof throwawayWallet>, signed: string[]) {
  await page.exposeFunction("__phantomSign", (b64: string) => {
    const bytes = Buffer.from(b64, "base64");
    signed.push(bytes.toString("utf8"));
    return wallet.sign(new Uint8Array(bytes));
  });
  await page.addInitScript((address) => {
    const w = window as unknown as Record<string, unknown> & { __phantomSign: (b64: string) => Promise<string> };
    w.phantom = {
      solana: {
        isPhantom: true,
        connect: async () => ({ publicKey: { toString: () => address } }),
        signMessage: async (msg: Uint8Array) => {
          const sig = await w.__phantomSign(btoa(String.fromCharCode(...msg)));
          return { signature: Uint8Array.from(atob(sig), (c) => c.charCodeAt(0)) };
        },
      },
    };
  }, wallet.address);
}

async function newCode(request: import("@playwright/test").APIRequestContext, account: ReturnType<typeof throwawayWallet>) {
  const r = await request.post("/api/wallets/link", { headers: { "x-wallet-proof": walletProof(account) } });
  expect(r.status()).toBe(201);
  return (await r.json()) as { code: string; account: string };
}

test("signed out: asks to sign in", async ({ page }) => {
  await page.goto("/add/link");
  await expect(page.getByText("Sign in to link a wallet")).toBeVisible();
});

test("choose a wallet: Phantom only; no other wallet brands and nothing coming soon (round 1)", async ({ page }) => {
  await signIn(page);
  await page.goto("/add/link");
  await expect(page.getByRole("button", { name: /coming soon/ })).toHaveCount(0);
  for (const gone of ["MetaMask", "Binance", "Coming soon"]) await expect(page.getByText(gone)).toHaveCount(0);
  await expect(page.getByText(/Signing a message can't move money/)).toBeVisible();
  // Asking for a code needs the Splash wallet's signature; the test wallet can't sign.
  await page.getByRole("button", { name: "Link Phantom" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("watch-only test wallet");
});

test("sending from an exchange points to the Hata and BLOX guides", async ({ page }) => {
  await signIn(page);
  await page.goto("/add/link");
  const card = page.getByRole("region", { name: "Sending from an exchange account?" });
  await expect(card.getByText(/Exchanges send from shared addresses/)).toBeVisible();
  await expect(card.getByRole("link", { name: "Hata guide" })).toHaveAttribute("href", "/add?guide=hata");
  await expect(card.getByRole("link", { name: "BLOX guide" })).toHaveAttribute("href", "/add?guide=blox");
});

test("a malformed or unknown code says so", async ({ page }) => {
  await page.goto("/add/link?code=bad");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("That link isn't valid. Start again in Splashz.");
  await page.goto(`/add/link?code=${"x".repeat(32)}`);
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("That link isn't valid. Start again from Splashz.");
});

test("outside Phantom, the page offers to open itself in Phantom", async ({ page, request }) => {
  const { code } = await newCode(request, throwawayWallet());
  await page.goto(`/add/link?code=${code}`);
  await expect(page.getByRole("button", { name: "Open in Phantom" })).toBeVisible();
});

test("inside Phantom: connect, sign the link message, linked; the code can't be reused", async ({ page, request }) => {
  const account = throwawayWallet();
  const mine = throwawayWallet();
  const signed: string[] = [];
  await fakePhantom(page, mine, signed);
  const { code } = await newCode(request, account);

  await page.goto(`/add/link?code=${code}`);
  await expect(page.getByText(`${account.address.slice(0, 4)}…${account.address.slice(-4)}`)).toBeVisible();
  await page.getByRole("button", { name: "Connect Phantom" }).click();
  await expect(page.getByText(`Connected ${mine.address.slice(0, 4)}…${mine.address.slice(-4)}`)).toBeVisible();
  await expect(page.getByLabel("Message you'll sign")).toContainText(`Link ${mine.address} to Splash account ${account.address} · nonce ${code}`);

  await page.getByRole("button", { name: "Sign to link" }).click();
  await expect(page.getByRole("heading", { name: "Wallet linked" })).toBeVisible();
  expect(signed).toHaveLength(1);
  expect(signed[0]).toMatch(new RegExp(`^Link ${mine.address} to Splash account ${account.address} · nonce ${code} · \\d{4}-`));
  expect(signed[0]).toContain("It can't move money.");

  // The account now lists the wallet.
  const list = await request.get("/api/wallets", { headers: { "x-wallet-proof": walletProof(account) } });
  expect((await list.json()).items).toEqual([expect.objectContaining({ address: mine.address, kind: "phantom" })]);

  // The same code is spent.
  await page.reload();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("already used");
  const again = throwawayWallet();
  const issuedAt = new Date().toISOString();
  const r = await request.post(`/api/wallets/link/${code}`, {
    data: { address: again.address, issuedAt, signature: again.signText(`Link ${again.address} to Splash account ${account.address} · nonce ${code} · ${issuedAt}\nSigning proves this wallet is yours. It can't move money.`), kind: "phantom" },
  });
  expect(r.status()).toBe(409);
});

test("a signature from another wallet is refused", async ({ request }) => {
  const account = throwawayWallet();
  const claimed = throwawayWallet();
  const signer = throwawayWallet();
  const { code } = await newCode(request, account);
  const issuedAt = new Date().toISOString();
  const message = `Link ${claimed.address} to Splash account ${account.address} · nonce ${code} · ${issuedAt}\nSigning proves this wallet is yours. It can't move money.`;
  const r = await request.post(`/api/wallets/link/${code}`, { data: { address: claimed.address, issuedAt, signature: signer.signText(message), kind: "phantom" } });
  expect(r.status()).toBe(400);
  expect((await r.json()).error).toBe("The signature doesn't match that wallet.");
});

test("guards: linking, linked wallets and deposit sources need the wallet's signature; the webhook needs its secret", async ({ request }, info) => {
  test.skip(info.project.name !== "light", "API checks run once");
  expect((await request.post("/api/wallets/link")).status()).toBe(401);
  expect((await request.get("/api/wallets")).status()).toBe(401);
  expect((await request.post("/api/deposits/dep_abc/source", { data: { kind: "exchange:hata" } })).status()).toBe(401);
  expect((await request.get("/api/deposits?owner=nope")).status()).toBe(400);
  const hook = await request.post("/api/webhooks/helius", { data: [] });
  expect(hook.status()).toBe(503);
  expect((await hook.json()).error).toContain("HELIUS_WEBHOOK_SECRET");
});
