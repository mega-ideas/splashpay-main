import { test, expect, signIn } from "./fixtures/api";
import { sheet } from "./fixtures/ui";

test("security without sign-in set up: honest states, nothing invented", async ({ page }) => {
  await page.goto("/me/security");
  await expect(page.getByText("Your wallet is yours · no seed phrase")).toBeVisible();
  await expect(page.getByText(/Splashz never holds your money\./)).toBeVisible();
  await expect(page.getByText(/Sign-in isn't set up on this deployment \(NEXT_PUBLIC_PRIVY_APP_ID\)/)).toBeVisible();
  // Signed out there's no session, so no Devices section.
  await expect(page.getByText("Devices", { exact: true })).toHaveCount(0);
  // Face ID for payments isn't confirmed yet: labelled, not claimed.
  await expect(page.getByText("Face ID for every payment")).toBeVisible();
  await expect(page.getByText("You approve every payment")).toBeVisible();
  await expect(page.getByText(/tap Confirm payment/)).toBeVisible();
  await expect(page.getByText("Coming soon", { exact: true })).toHaveCount(1);
  // Verify once opens its page and says "Not yet": no made-up status.
  const verify = page.getByRole("link", { name: /Verify once/ });
  await expect(verify).toHaveAttribute("href", "/me/verify");
  await expect(verify.getByText("Not yet", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Export private key/ })).toBeDisabled();
  await expect(page.getByText("Splashz will never ask for your private key.")).toBeVisible();
});

test("export private key: three warnings and a tick first; the test wallet has no key", async ({ page }) => {
  await signIn(page);
  await page.goto("/me/security");
  await page.getByRole("button", { name: /Export private key/ }).click();
  const s = sheet(page, "Export private key");
  await expect(s.getByText("It opens in a secure window that Splashz can't read.")).toBeVisible();
  await expect(s.getByRole("list", { name: "Before you export" }).getByRole("listitem")).toHaveCount(3);
  await expect(s.getByText("Anyone with this key can take all your money.")).toBeVisible();
  await expect(s.getByText("Splashz will never ask you for it. No one from Splashz will.")).toBeVisible();
  await expect(s.getByText("Only use it to move your wallet into Phantom or another wallet you trust.")).toBeVisible();
  await expect(s.getByText(/Face ID/)).toHaveCount(0);

  const show = s.getByRole("button", { name: "Show my key" });
  await expect(show).toBeDisabled();
  await s.getByRole("checkbox", { name: "I understand and I'm in a private place" }).check();
  await expect(show).toBeEnabled();
  await show.click();
  await expect(s.getByRole("alert")).toContainText("watch-only test wallet");

  await s.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet(page, "Export private key")).toHaveCount(0);
  // Opening again starts unticked.
  await page.getByRole("button", { name: /Export private key/ }).click();
  await expect(sheet(page, "Export private key").getByRole("checkbox")).not.toBeChecked();
});

test("devices: only this device, named from the browser; nothing invented", async ({ page }) => {
  await signIn(page);
  await page.goto("/me/security");
  const devices = page.getByRole("region", { name: "Devices" });
  await expect(devices.getByText("This device · Active now")).toBeVisible();
  // Playwright's Chromium on Linux/Windows/Mac: a real label, not a made-up phone.
  await expect(devices.getByText(/^(Chrome|Chromium|Edge) on (Linux|Windows|Mac)$|^This browser$/)).toBeVisible();
  await expect(devices.getByText("On a desktop or another phone?")).toBeVisible();
  await expect(devices.getByText("Sign in with the same Google, email or passkey.")).toBeVisible();
  await expect(devices.getByText(/iPhone/)).toHaveCount(0);
});

test("theme and appearance are one tap away", async ({ page }) => {
  await page.goto("/me/security");
  await page.getByRole("link", { name: "Theme" }).click();
  await expect(page).toHaveURL(/\/me\/theme$/);
});
