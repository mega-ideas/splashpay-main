import { test, expect, signIn } from "./fixtures/api";

// Copy rules from CLAUDE.md, checked on what users actually see.
const PAGES = ["/", "/grow", "/market", "/zeke", "/send", "/receive", "/cash-out", "/add", "/card", "/me/security", "/me/appearance", "/m/kopi-corner/t/7", "/shop/kopi-corner", "/scan", "/scan/duitnow", "/assets", "/assets/USDC", "/recipients", "/recipients/new", "/shops", "/business", "/more", "/me", "/grow/explore", "/grow/funds"];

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
  });
}

test("the card is issued by a licensed partner", async ({ page }) => {
  await page.goto("/card");
  await expect(page.getByText(/Issued by a licensed partner/)).toBeVisible();
});

test("security says Splashz never holds your money", async ({ page }) => {
  await page.goto("/me/security");
  await expect(page.getByText(/Splashz never holds your money\./)).toBeVisible();
});
