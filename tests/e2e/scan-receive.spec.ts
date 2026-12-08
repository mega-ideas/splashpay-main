import QRCode from "qrcode";
import { test, expect, signIn } from "./fixtures/api";
import { DEVNET_USDC, E2E_WALLET } from "./fixtures/addresses";

test("Scan is dark in both themes", async ({ page }) => {
  await page.goto("/scan");
  const main = page.locator("main[data-theme=dark]");
  await expect(main).toBeVisible();
  await expect(main).toHaveCSS("background-color", "rgb(5, 5, 7)");
});

test("Scan: without a camera, a pasted table link opens the menu", async ({ page }) => {
  await page.goto("/scan");
  await expect(page.getByRole("status")).toHaveText(/Camera is off|Point at a shop, café table or friend's QR/);
  await page.getByRole("textbox", { name: "Table link" }).fill("https://splash.example/m/kopi-corner/t/7");
  await page.getByRole("button", { name: "Open" }).click();
  // Only the path is used, never the other site.
  await expect(page).toHaveURL(/\/m\/kopi-corner\/t\/7$/);
  await expect(page.getByRole("heading", { name: "Kopi Corner" })).toBeVisible();
});

test("Scan: shows what it reads and links to Shops on Splashz", async ({ page }) => {
  await page.goto("/scan");
  await expect(page.getByRole("tab", { name: "Scan" })).toHaveAttribute("aria-selected", "true");
  const reads = page.getByRole("list", { name: "Splashz reads" });
  await expect(reads).toContainText("Splashz Menus");
  await expect(reads).toContainText("Solana Pay");
  await expect(reads).toContainText("DuitNow, QRIS, PromptPay (soon)");
  await page.getByRole("link", { name: /Shops on Splashz/ }).click();
  await expect(page).toHaveURL(/\/shops$/);
});

test("Scan: other codes get a plain answer", async ({ page }) => {
  await page.goto("/scan");
  const box = page.getByRole("textbox", { name: "Table link" });
  await box.fill("hello");
  await page.getByRole("button", { name: "Open" }).click();
  await expect(page.getByRole("status")).toHaveText("That QR isn't a Splashz table QR.");

  await box.fill(E2E_WALLET);
  await page.getByRole("button", { name: "Open" }).click();
  await expect(page).toHaveURL(/\/scan\/solana-pay\?request=address$/);
  await expect(page.getByText("Sending to a Solana address is coming soon")).toBeVisible();
  await expect(page.getByText("No payment was made.", { exact: false })).toBeVisible();
});

test("Scan: a Solana Pay link gets an honest coming-soon screen", async ({ page }) => {
  await page.goto("/scan");
  await page.getByRole("textbox", { name: "Table link" }).fill(`solana:${E2E_WALLET}?amount=1&label=Kopi`);
  await page.getByRole("button", { name: "Open" }).click();
  await expect(page).toHaveURL(/\/scan\/solana-pay\?request=transfer$/);
  await expect(page.getByText("Paying a Solana Pay request is coming soon")).toBeVisible();
  await expect(page.getByRole("link", { name: /Shops on Splashz Menus work today/ })).toHaveAttribute("href", "/shops");
});

test("Scan: a photo of a table QR opens the menu (jsQR)", async ({ page }) => {
  await page.goto("/scan");
  const png = await QRCode.toBuffer("https://splash.example/m/kopi-corner/t/takeaway", { margin: 4, scale: 8 });
  await page.locator('input[type="file"]').setInputFiles({ name: "qr.png", mimeType: "image/png", buffer: png });
  await expect(page).toHaveURL(/\/m\/kopi-corner\/t\/takeaway$/);
  await expect(page.getByText("Takeaway", { exact: true })).toBeVisible();
});

test("Scan: My QR asks to sign in, then shows your receive QR", async ({ page }) => {
  await page.goto("/scan");
  await page.getByRole("tab", { name: "My QR" }).click();
  await expect(page.getByText("Sign in to show your QR.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to Receive" })).toHaveAttribute("href", "/receive");
});

test("Scan: My QR, signed in", async ({ page }) => {
  await signIn(page);
  await page.goto("/scan");
  await page.getByRole("tab", { name: "My QR" }).click();
  await expect(page.getByRole("img", { name: "QR code of your Solana address" })).toBeVisible();
  await expect(page.getByText(`${E2E_WALLET.slice(0, 6)}…${E2E_WALLET.slice(-6)}`)).toBeVisible();
  // Scanning an address in Splashz isn't a payment yet, so the copy doesn't promise it.
  await expect(page.getByText("Friends on Splashz can send to your @handle. Other Solana wallets can send USDC to this address.", { exact: false })).toBeVisible();
});

test("DuitNow stays coming soon and points at Splashz Menus shops", async ({ page }) => {
  await page.goto("/scan/duitnow");
  await expect(page.getByText("Paying DuitNow QR shops is coming soon")).toBeVisible();
  await expect(page.getByRole("link", { name: /Shops on Splashz Menus work today/ })).toHaveAttribute("href", "/shops");
  await expect(page.getByRole("link", { name: /verify once first/ })).toHaveAttribute("href", "/me/verify");
});

test("A QRIS code opens its own coming-soon page", async ({ page }) => {
  await page.goto("/scan");
  await page.getByLabel("Table link").fill("00020101021126180014ID.CO.QRIS.WWW5204581253033605802ID6304ABCD");
  await page.getByRole("button", { name: "Open" }).click();
  await expect(page).toHaveURL(/\/scan\/local\/qris$/);
  await expect(page.getByText("Paying QRIS shops is coming soon")).toBeVisible();
  await expect(page.getByText(/bank QR from Indonesia/)).toBeVisible();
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
  await expect(page.getByText("This address is your own wallet. Splashz never holds your money.")).toBeVisible();
  await page.getByRole("button", { name: "Copy address" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(E2E_WALLET);
});

test("Receive: @handle, short address, Add money and Share my address", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page);
  await page.goto("/receive");
  await expect(page.getByRole("tab", { name: "My QR" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("@sky", { exact: true })).toBeVisible();
  await expect(page.getByText(`${E2E_WALLET.slice(0, 4)}…${E2E_WALLET.slice(-4)}`)).toBeVisible();
  await expect(page.getByRole("link", { name: /Add money/ })).toHaveAttribute("href", "/add");
  // No Web Share in the test browser: Share copies the text instead.
  await page.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined, configurable: true }));
  await page.getByRole("button", { name: "Share my address" }).click();
  await expect(page.getByRole("button", { name: "Copied to share" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`Pay me on Splashz: @sky · my Solana address ${E2E_WALLET}`);
});

test("Receive: Request amount makes a Solana Pay QR for that token and amount", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page);
  await page.goto("/receive");
  await page.getByRole("tab", { name: "Request amount" }).click();
  await expect(page.getByText("Type an amount to make a QR for exactly that much.")).toBeVisible();
  await page.getByRole("textbox", { name: "Amount in USDC" }).fill("12.50");
  await expect(page.getByRole("img", { name: "QR code requesting 12.5 USDC" }).locator("svg")).toBeVisible();
  await page.getByRole("button", { name: "Copy link" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`solana:${E2E_WALLET}?amount=12.5&spl-token=${DEVNET_USDC}&label=Splashz`);
  await page.getByRole("textbox", { name: "Amount in USDC" }).fill("0");
  await expect(page.getByText("Enter an amount like 25 or 12.50.")).toBeVisible();
});
