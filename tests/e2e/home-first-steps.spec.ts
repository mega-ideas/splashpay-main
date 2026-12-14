import { test, expect, fakeApi, signIn, defaults, MYR_PER_USDC, NOW } from "./fixtures/api";
import { E2E_WALLET } from "./fixtures/addresses";

// An empty wallet is the first thing a new person sees, and for a judge
// opening the live link it is the ONLY thing they see until they fund it.
// RM 0.00 over blank space tells them nothing, so Home now offers the two
// steps that start the app. These tests hold it to appearing exactly when
// the wallet is empty and never once there is money.

const EMPTY_BALANCES = {
  owner: E2E_WALLET,
  tokens: [],
  totalSen: "0",
  myrPerUsdc: MYR_PER_USDC,
  priceAsOf: NOW(),
  priceStale: false,
};

test("an empty wallet is offered the two steps that start the app", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/balances": EMPTY_BALANCES });
  await page.goto("/");

  const steps = page.getByRole("region", { name: "New here? Two steps." });
  await expect(steps).toBeVisible();

  // Both steps go somewhere real. A step that 404s would be worse than none.
  const put = steps.getByRole("link", { name: /Put money in/ });
  const scan = steps.getByRole("link", { name: /Scan a table/ });
  await expect(put).toHaveAttribute("href", "/add");
  await expect(scan).toHaveAttribute("href", "/scan");

  // Order is the whole point: you cannot pay for a kopi with an empty wallet.
  const hrefs = await steps.getByRole("link").evaluateAll((els) => els.map((e) => e.getAttribute("href")));
  expect(hrefs).toEqual(["/add", "/scan"]);

  // Touch targets, per the 44 px floor.
  for (const link of [put, scan]) {
    const box = await link.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
});

test("a wallet with money is not told how to start", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/balances": defaults["/api/balances"] });
  await page.goto("/");

  // The balance has to have loaded before absence means anything.
  await expect(page.getByLabel("Total balance")).toBeVisible();
  await expect(page.getByRole("region", { name: "New here? Two steps." })).toHaveCount(0);
});

test("the old masthead no longer eats the fold", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/balances": defaults["/api/balances"] });
  await page.goto("/");

  await expect(page.getByText("Your overview.")).toHaveCount(0);

  // What it was costing: the four money actions now start above 844 px.
  const add = page.getByRole("link", { name: "Add", exact: true });
  const box = await add.boundingBox();
  expect(box!.y).toBeLessThan(844);
});
