import { test, expect, signIn } from "./fixtures/api";

// Copy rules from CLAUDE.md, checked on what users actually see.
const PAGES = ["/", "/grow", "/market", "/zeke", "/send", "/receive", "/cash-out", "/add", "/card", "/me/security", "/me/theme", "/m/kopi-corner/t/7", "/shop/kopi-corner", "/scan", "/scan/duitnow", "/assets", "/assets/USDC", "/recipients", "/recipients/new", "/shops", "/business", "/more", "/me", "/grow/explore", "/grow/how", "/history"];

test.beforeEach(({}, info) => test.skip(info.project.name !== "light", "copy is the same in both themes"));

for (const path of PAGES) {
  test(`copy rules hold on ${path}`, async ({ page }) => {
    await signIn(page);
    await page.goto(path);
    await page.waitForLoadState("networkidle").catch(() => {});
    const text = await page.locator("body").innerText();
    expect(text).not.toMatch(/pay a supplier/i);
    expect(text).not.toMatch(/MYRC[^.]*shariah[- ]compliant/i);
    expect(text).not.toMatch(/shariah[- ]compliant[^.]*MYRC/i);
    if (/card/i.test(text)) expect(text).not.toMatch(/card[^.]*non-custodial/i);
    expect(text).not.toMatch(/\bwe hold your|holds? your funds\b/i);
    // Developer setting names never reach the screen (round 1, A3).
    expect(text).not.toMatch(/NEXT_PUBLIC_|process\.env/);
  });
}

test("the card is a concept: sample data, no apply, borrow or get-card button, no credit or loan", async ({ page }) => {
  await page.goto("/card");
  await expect(page.getByText("Concept with sample data. Splashz Card isn't available.", { exact: true })).toBeVisible();
  await expect(page.getByText("Splashz is a non-custodial interface: it doesn't lend, set rates or hold your assets.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /apply|borrow|get (the |a )?card/i })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /apply|borrow|get (the |a )?card/i })).toHaveCount(0);
  const text = await page.locator("main").innerText();
  expect(text).not.toMatch(/Splashz Credit|loan/i);
  await expect(page.getByRole("switch", { name: /Top up from Earn when low/ })).toHaveAttribute("aria-disabled", "true");
});

test("security says Splashz never holds your money", async ({ page }) => {
  await page.goto("/me/security");
  await expect(page.getByText(/Splashz never holds your money\./)).toBeVisible();
});
