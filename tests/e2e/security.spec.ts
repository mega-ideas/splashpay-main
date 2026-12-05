import { test, expect, signIn } from "./fixtures/api";
import { sheet } from "./fixtures/ui";

test("security without sign-in set up: honest states, nothing invented", async ({ page }) => {
  await page.goto("/me/security");
  await expect(page.getByText("Your wallet is yours · no seed phrase")).toBeVisible();
  await expect(page.getByText(/Splash never holds your money\./)).toBeVisible();
  await expect(page.getByText(/Sign-in isn't set up on this deployment \(NEXT_PUBLIC_PRIVY_APP_ID\)/)).toBeVisible();
  // Privy doesn't list devices, so there's no Devices section to fake.
  await expect(page.getByText("Devices", { exact: true })).toHaveCount(0);
  // Face ID for payments isn't confirmed yet: labelled, not claimed.
  await expect(page.getByText("Face ID for every payment")).toBeVisible();
  await expect(page.getByText("You approve every payment")).toBeVisible();
  await expect(page.getByText(/tap Confirm payment/)).toBeVisible();
  await expect(page.getByText("Coming soon", { exact: true })).toHaveCount(2);
  await expect(page.getByRole("button", { name: /Export private key/ })).toBeDisabled();
  await expect(page.getByText("Splash will never ask for your private key.")).toBeVisible();
});

test("export private key: three warnings and a tick first; the test wallet has no key", async ({ page }) => {
  await signIn(page);
  await page.goto("/me/security");
  await page.getByRole("button", { name: /Export private key/ }).click();
  const s = sheet(page, "Export private key");
  await expect(s.getByText("It opens in a secure window that Splash can't read.")).toBeVisible();
  await expect(s.getByRole("list", { name: "Before you export" }).getByRole("listitem")).toHaveCount(3);
  await expect(s.getByText("Anyone with this key can take all your money.")).toBeVisible();
  await expect(s.getByText("Splash will never ask for your private key.")).toBeVisible();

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

test("appearance is one tap away", async ({ page }) => {
  await page.goto("/me/security");
  await page.getByRole("link", { name: "Appearance" }).click();
  await expect(page).toHaveURL(/\/me\/appearance$/);
});
