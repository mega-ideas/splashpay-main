import { test, expect, signIn, fakeApi, json } from "./fixtures/api";
import { review, split } from "./fixtures/checkout";
import { E2E_WALLET } from "./fixtures/addresses";
import { amount, sheet } from "./fixtures/ui";
import type { Page } from "@playwright/test";

/**
 * Splitting a table's bill between the people at it (D53).
 *
 * Each share is an ordinary open order with its own Solana Pay code, so what
 * this walks is the real shape of the feature: pick how many people, get a
 * code each, and watch the shares land one at a time. The order routes are
 * faked (they need CoinGecko and a devnet simulation), so these tests are
 * about the screen and the arithmetic it shows, not about the chain.
 */

const MENU = "/m/kopi-corner/t/7";
const LINES = [
  { itemId: "a", name: "Kopi O", qty: 2, unitSen: 350 },
  { itemId: "b", name: "Roti bakar kaya", qty: 1, unitSen: 550 },
];

async function signInForCheckout(page: Page) {
  await signIn(page);
  await page.addInitScript((wallet) => {
    const value = btoa(JSON.stringify({ wallet, issuedAt: new Date().toISOString(), signature: btoa("e2e") }));
    sessionStorage.setItem(`splashz-proof:v2:${wallet}`, value);
  }, E2E_WALLET);
}

/** Cart → "Pay with Splashz" → the review, where splitting is offered. */
async function toReview(page: Page) {
  await page.goto(MENU);
  await page.getByRole("button", { name: "Add Kopi O" }).click();
  await page.getByRole("button", { name: "Add Kopi O" }).click();
  await page.getByRole("button", { name: "Add Roti bakar kaya" }).click();
  await page.getByRole("button", { name: "Pay with Splashz" }).click();
  // Splitting sits at the top of the pay screen, above the token picker: the
  // table decides how to divide the bill before anyone picks what to pay in.
  await expect(page.getByRole("heading", { name: "Split the bill" })).toBeVisible();
}

test("the review offers a split, and only up to the people it can divide between", async ({ page }) => {
  await signInForCheckout(page);
  await fakeApi(page, { "/api/orders/quote": async (route) => json(route, review(1250, LINES)) });
  await toReview(page);

  const ways = page.getByRole("group", { name: "Split the bill between" });
  for (const n of [2, 3, 4, 5, 6]) {
    await expect(ways.getByRole("button", { name: `Split between ${n} people` })).toBeVisible();
  }
  // RM 12.50 is 1,250 sen, so every one of these can divide.
  for (const n of [2, 3, 4, 5, 6]) {
    await expect(ways.getByRole("button", { name: `Split between ${n} people` })).toBeEnabled();
  }
});

test("three ways: a code each, the shares add up to the bill, and nothing is paid yet", async ({ page }) => {
  await signInForCheckout(page);
  let sent: Record<string, unknown> | null = null;
  await fakeApi(page, {
    "/api/orders/quote": async (route) => json(route, review(1250, LINES)),
    "/api/split": async (route) => {
      sent = route.request().postDataJSON();
      await json(route, split(1250, 3), 201);
    },
    // The sheet polls this while people scan; nothing has been paid yet.
    "/api/split/spl_e2e_1": async (route) => json(route, split(1250, 3)),
  });
  await toReview(page);
  await page.getByRole("button", { name: "Split between 3 people" }).click();

  const s = sheet(page, "Split the table");
  await expect(s).toBeVisible();
  // The server is asked for three ways on this table's own cart.
  expect(sent).toMatchObject({ shop: "kopi-corner", table: "7", ways: 3 });

  // The whole bill, and how far along the table is. The total is named for
  // screen readers, because a share can carry the same figure as the bill.
  await expect(amount(s, "The whole bill, RM 12.50")).toBeVisible();
  await expect(s.getByText("Kopi Corner · 0 of 3 paid")).toBeVisible();

  // 1,250 sen three ways is 4.17 + 4.17 + 4.16, which is 12.50 exactly.
  await s.getByRole("tab", { name: "Share 1 of 3, not paid yet" }).click();
  await expect(amount(s, "RM 4.17")).toBeVisible();
  await expect(s.getByLabel("Solana Pay code for Share 1 of 3")).toBeVisible();

  await s.getByRole("tab", { name: "Share 3 of 3, not paid yet" }).click();
  await expect(amount(s, "RM 4.16")).toBeVisible();
  await expect(s.getByLabel("Solana Pay code for Share 3 of 3")).toBeVisible();

  await expect(s.getByText("Everyone scans their own share and pays from their own wallet. Splashz never holds your money.")).toBeVisible();
});

test("a share that is paid shows as paid, and the count follows it", async ({ page }) => {
  await signInForCheckout(page);
  await fakeApi(page, {
    "/api/orders/quote": async (route) => json(route, review(1250, LINES)),
    "/api/split": async (route) => json(route, split(1250, 3), 201),
    // The first person has paid by the time the sheet polls.
    "/api/split/spl_e2e_1": async (route) => json(route, split(1250, 3, [0])),
  });
  await toReview(page);
  await page.getByRole("button", { name: "Split between 3 people" }).click();

  const s = sheet(page, "Split the table");
  await expect(s.getByText("Kopi Corner · 1 of 3 paid")).toBeVisible();

  // A paid share shows "Paid" in place of its code: there is nothing left to
  // scan, and a live QR for a settled order is the one thing that would make
  // someone pay twice.
  await s.getByRole("tab", { name: "Share 1 of 3, paid" }).click();
  // Exact: "Kopi Corner · 1 of 3 paid" is on the same sheet.
  await expect(s.getByText("Paid", { exact: true })).toBeVisible();
  await expect(s.getByLabel("Solana Pay code for Share 1 of 3")).toHaveCount(0);

  // The shares nobody has paid still have theirs.
  await s.getByRole("tab", { name: "Share 2 of 3, not paid yet" }).click();
  await expect(s.getByLabel("Solana Pay code for Share 2 of 3")).toBeVisible();
});

test("the sheet shows the first share still to pay, not a paid one", async ({ page }) => {
  await signInForCheckout(page);
  await fakeApi(page, {
    "/api/orders/quote": async (route) => json(route, review(1250, LINES)),
    "/api/split": async (route) => json(route, split(1250, 3), 201),
    // Share 1 is paid by the time the sheet first polls.
    "/api/split/spl_e2e_1": async (route) => json(route, split(1250, 3, [0])),
  });
  await toReview(page);
  await page.getByRole("button", { name: "Split between 3 people" }).click();

  // Without anyone tapping, the code on screen is share 2's: a paid share has
  // nothing left to scan, so showing it first would waste the table's time.
  const s = sheet(page, "Split the table");
  await expect(s.getByLabel("Solana Pay code for Share 2 of 3")).toBeVisible();
  await expect(s.getByRole("tab", { name: "Share 2 of 3, not paid yet" })).toHaveAttribute("aria-selected", "true");

  // But a share the person picks themselves stays picked, even a paid one:
  // the view must not move under a phone that is mid-scan.
  await s.getByRole("tab", { name: "Share 1 of 3, paid" }).click();
  await expect(s.getByText("Paid", { exact: true })).toBeVisible();
  await expect(s.getByLabel("Solana Pay code for Share 2 of 3")).toHaveCount(0);
});

test("the bill can't be split between more people than it has sen", async ({ page }) => {
  await signInForCheckout(page);
  // A 3 sen bill: two or three ways works, more cannot without a share of
  // nothing, so those ways are dimmed rather than quietly accepted.
  await fakeApi(page, { "/api/orders/quote": async (route) => json(route, review(3, LINES)) });
  await toReview(page);

  const ways = page.getByRole("group", { name: "Split the bill between" });
  await expect(ways.getByRole("button", { name: "Split between 2 people" })).toBeEnabled();
  await expect(ways.getByRole("button", { name: "Split between 3 people" })).toBeEnabled();
  for (const n of [4, 5, 6]) {
    await expect(ways.getByRole("button", { name: `Split between ${n} people` })).toBeDisabled();
  }
});

test("when the server refuses the split, the table is told and nothing opens", async ({ page }) => {
  await signInForCheckout(page);
  await fakeApi(page, {
    "/api/orders/quote": async (route) => json(route, review(1250, LINES)),
    "/api/split": async (route) => json(route, { error: "This bill is too small to split that many ways." }, 400),
  });
  await toReview(page);
  await page.getByRole("button", { name: "Split between 4 people" }).click();

  await expect(page.getByRole("main").getByRole("alert")).toHaveText("This bill is too small to split that many ways.");
  await expect(sheet(page, "Split the table")).toHaveCount(0);
});

test("splitting is offered above the token picker, not under the Pay button", async ({ page }) => {
  await signInForCheckout(page);
  await fakeApi(page, { "/api/orders/quote": async (route) => json(route, review(1250, LINES)) });
  await toReview(page);

  // The order on the page is the order of the decisions: how many of us, then
  // what do I pay in, then pay. Asserted by position so a future tidy-up
  // cannot quietly push splitting back to the bottom of the screen.
  const split = page.getByRole("heading", { name: "Split the bill" });
  const payWith = page.getByRole("heading", { name: "Pay with" });
  const box = await split.boundingBox();
  const payWithBox = await payWith.boundingBox();
  expect(box).not.toBeNull();
  expect(payWithBox).not.toBeNull();
  expect(box!.y).toBeLessThan(payWithBox!.y);
});
