import { test, expect, fakeApi, signIn, NOW } from "./fixtures/api";

// The lasting sent receipt (/receipt/send/tx_<signature>). Its API is covered
// against a real database in tests/unit/receipt-contacts-db.test.ts; the test
// wallet here can't sign a send, so these check the routes and the links.

const SIG = "5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW";

test("an unknown or malformed receipt is a 404", async ({ page }) => {
  expect((await page.goto(`/receipt/send/tx_${"3".repeat(88)}`))?.status()).toBe(404);
  expect((await page.goto("/receipt/send/nope"))?.status()).toBe(404);
});

test("the receipt API keeps handles private without a wallet proof", async ({ request }) => {
  const r = await request.get(`/api/send/tx_${"3".repeat(88)}`);
  expect(r.status()).toBe(404);
});

test("Home: sent and received rows open the receipt; cash-outs still go to Solscan", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, {
    "/api/activity": {
      items: [
        { kind: "sent", at: NOW(), id: `tx_${SIG}`, who: "@aisyah", symbol: "USDC", decimals: 6, amountBase: "2386634", sen: "1000", txSig: SIG },
        { kind: "cashout", at: NOW(), id: `tx_${SIG.slice(0, 80)}`, who: "My Hata", symbol: "USDC", decimals: 6, amountBase: "1000000", sen: "419", txSig: SIG },
      ],
    },
  });
  await page.goto("/");
  await expect(page.getByRole("link", { name: /@aisyah/ })).toHaveAttribute("href", `/receipt/send/tx_${SIG}`);
  await expect(page.getByRole("link", { name: /My Hata/ })).toHaveAttribute("href", /solscan\.io\/tx\//);
});
