import { test, expect, signIn, fakeApi, defaults } from "./fixtures/api";
import { sheet } from "./fixtures/ui";

test("live rate and 30-day average, risk copy, deposits off on devnet", async ({ page }) => {
  await signIn(page);
  let asked = "";
  await fakeApi(page, {
    "/api/earn": async (route) => {
      asked = new URL(route.request().url()).search;
      await route.fulfill({ json: defaults["/api/earn"] });
    },
  });
  await page.goto("/grow");
  await expect(page.getByRole("heading", { name: "Grow" })).toBeVisible();
  await expect(page.getByText(/Mainnet only\..*The rates below are live from mainnet\./)).toBeVisible();
  await expect(page.getByText("3.25%").first()).toBeVisible();
  await expect(page.getByText("4.47%")).toBeVisible();
  await expect(page.getByText("30-day avg")).toBeVisible();
  await expect(page.getByText(/^Interest-based, not Shariah\..*Splash never holds your money\..*DeFiLlama\.$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Add USDC" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Withdraw" })).toBeDisabled();
  expect(asked).toContain("owner=");

  // Not-yet-real features say Coming soon.
  await expect(page.getByText("Pay from Earn")).toBeVisible();
  await expect(page.getByText("Coming soon")).toHaveCount(2);
});

test("About Earn explains the risk and closes with Escape", async ({ page }) => {
  await page.goto("/grow");
  await page.getByRole("button", { name: "About Earn" }).click();
  const s = sheet(page, "About Earn");
  await expect(s).toBeVisible();
  await expect(s.getByText(/Interest-based, not Shariah\./)).toBeVisible();
  await expect(s.getByText(/licensed fund manager/)).toBeVisible();
  await expect(s.getByText(/Contracts can fail/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(s).toBeHidden();
  await expect(page.getByRole("button", { name: "About Earn" })).toBeFocused();
});

test("when the rate source is down, it says so instead of showing a number", async ({ page }) => {
  await fakeApi(page, { "/api/earn": (route) => route.fulfill({ status: 503, json: { error: "Jupiter Lend is unavailable right now." } }) });
  await page.goto("/grow");
  await expect(page.getByText("3.25%")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add USDC" })).toBeDisabled();
});
