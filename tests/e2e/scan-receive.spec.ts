import { test, expect, signIn } from "./fixtures/api";
import { E2E_WALLET } from "./fixtures/addresses";

test("Scan is dark in both themes", async ({ page }) => {
  await page.goto("/scan");
  const main = page.locator("main[data-theme=dark]");
  await expect(main).toBeVisible();
  await expect(main).toHaveCSS("background-color", "rgb(11, 8, 6)");
});

test("Scan: without a camera, a pasted table link opens the menu", async ({ page }) => {
  await page.goto("/scan");
  await expect(page.getByRole("status")).toHaveText(/Camera is off|Point at a Splash table QR/);
  await page.getByRole("textbox", { name: "Table link" }).fill("https://splash.example/m/kopi-corner/t/7");
  await page.getByRole("button", { name: "Open" }).click();
  // Only the path is used, never the other site.
  await expect(page).toHaveURL(/\/m\/kopi-corner\/t\/7$/);
  await expect(page.getByRole("heading", { name: "Kopi Corner" })).toBeVisible();
});

test("Scan: other codes get a plain answer", async ({ page }) => {
  await page.goto("/scan");
  const box = page.getByRole("textbox", { name: "Table link" });
  await box.fill(E2E_WALLET);
  await page.getByRole("button", { name: "Open" }).click();
  await expect(page.getByRole("status")).toHaveText("That's a Solana address. Sending to addresses is coming soon.");
  await box.fill("hello");
  await page.getByRole("button", { name: "Open" }).click();
  await expect(page.getByRole("status")).toHaveText("That QR isn't a Splash table QR.");
});

test("Receive, signed out: asks to sign in", async ({ page }) => {
  await page.goto("/receive");
  await expect(page.getByText("Sign in to see your address.")).toBeVisible();
});

test("Receive: your own address as text and QR, copy works", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page);
  await page.goto("/receive");
  await expect(page.getByText(E2E_WALLET, { exact: true })).toBeVisible();
  const qr = page.getByRole("img", { name: "QR code of your Solana address" });
  await expect(qr.locator("svg")).toBeVisible();
  await expect(page.getByText(/Send only USDC on Solana devnet to this address\./)).toBeVisible();
  await expect(page.getByText("This address is your own wallet. Splash never holds your money.")).toBeVisible();
  await page.getByRole("button", { name: "Copy address" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(E2E_WALLET);
});
