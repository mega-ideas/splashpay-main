import { test, expect, fakeApi, signIn, defaults } from "./fixtures/api";

// Cash accounts are a concept. These tests exist mostly to hold it to that:
// the screen must say what it is, must not hand anyone an account number to
// send real money to, and must never claim Splashz holds the money.

const rates = {
  rates: [
    { code: "usd", label: "USD", name: "US dollar", symbol: "$", perUsdc: "99971100" },
    { code: "gbp", label: "GBP", name: "British pound", symbol: "£", perUsdc: "77799100" },
    { code: "eur", label: "EUR", name: "Euro", symbol: "€", perUsdc: "93046600" },
  ],
  asOf: "2026-12-15T04:00:00.000Z",
  stale: false,
};

async function openCash(page: Parameters<typeof signIn>[0]) {
  await signIn(page);
  await fakeApi(page, { ...defaults, "/api/fiat": rates });
  await page.goto("/assets");
  await page.getByRole("tab", { name: "cash" }).click();
}

test("the cash tab says plainly that it isn't real", async ({ page }) => {
  await openCash(page);
  const note = page.getByRole("note");
  await expect(note.getByText("Concept with sample data. Cash accounts aren't available.")).toBeVisible();
  await expect(note.getByText(/never holds your money/)).toBeVisible();
});

test("it never claims a licence or a partner it doesn't have", async ({ page }) => {
  await openCash(page);
  await expect(page.getByRole("note").getByText(/licensed banking partner/)).toBeVisible();
  // The partner is unnamed on purpose: nothing is signed.
  const text = (await page.locator("main").innerText()).toLowerCase();
  expect(text).not.toContain("noah");
});

test("there is no account number anywhere to send money to", async ({ page }) => {
  await openCash(page);
  const text = await page.locator("main").innerText();
  // An IBAN, a sort code, a routing number: the one thing a person could act
  // on and lose real money to. None of them, not even a sample.
  expect(text).not.toMatch(/\b[A-Z]{2}\d{2}[A-Z0-9]{10,}\b/); // IBAN
  expect(text).not.toMatch(/\b\d{2}-\d{2}-\d{2}\b/); // UK sort code
  expect(text).not.toMatch(/\b\d{9}\b/); // US routing number
  expect(text.toLowerCase()).not.toContain("iban");
  // The copy may say there ISN'T one; what must not appear is a number to copy.
  expect(text).not.toMatch(/\b(?:\d[ -]?){12,}\b/);
});

test("it shows what the wallet is worth, per currency, with the source", async ({ page }) => {
  await openCash(page);
  for (const label of ["USD", "GBP", "EUR"]) {
    await expect(page.getByRole("list", { name: "Cash accounts" }).getByText(label, { exact: true })).toBeVisible();
  }
  await expect(page.getByText(/Rates by CoinGecko/)).toBeVisible();
});

test("it is honest about what making it real would take", async ({ page }) => {
  await openCash(page);
  await expect(page.getByText("What it would take to make this real")).toBeVisible();
  await expect(page.getByText(/Identity checks on every account holder/)).toBeVisible();
});

test("the crypto tab is still what you land on", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, defaults);
  await page.goto("/assets");
  await expect(page.getByRole("tab", { name: "crypto" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("list", { name: "Your tokens" })).toBeVisible();
});
