import { test, expect, signIn, fakeApi } from "./fixtures/api";
import { sheet } from "./fixtures/ui";

// Me, Change photo, .sns link-out, What's next and the Verify once page.
// /api/me is faked by the fixtures ({ handle: "sky" }); the watch-only wallet
// stands in for sign-in. Round 1 cut every "Soon" row from Me.

/** A 1×1 PNG, made in the test: nothing leaves the browser. */
const PNG_1X1 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test("signed out: asks to sign in, says it isn't set up here", async ({ page }) => {
  await page.goto("/me");
  await expect(page.getByRole("heading", { name: "Sign in to see your profile" })).toBeVisible();
  await expect(page.getByText("Sign-in isn't available right now. Try again in a few minutes.")).toBeVisible();
  await expect(page.getByText(/Splashz never holds your money/)).toBeVisible();
});

test("signed in: handle, wallet, links to security and appearance; no Soon rows", async ({ page }) => {
  await signIn(page);
  let asked = "";
  await fakeApi(page, {
    "/api/me": async (route) => {
      asked = new URL(route.request().url()).search;
      await route.fulfill({ json: { handle: "sky" } });
    },
  });
  await page.goto("/me");
  // No display name yet: the @handle is the big line, with a way to add a name.
  await expect(page.getByText("@sky", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add your name" })).toBeVisible();
  await expect(page.getByText("CJgN…CX7T")).toBeVisible();
  expect(asked).toContain("wallet=CJgNr76mw4yX4ED6LabDQjKdn64x7d4ySzVDLUgdCX7T");
  // Round 1: no "ID not verified" chip and no Verify once row (verification isn't built).
  await expect(page.getByText("ID not verified")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Your keys/ })).toHaveAttribute("href", "/me/security");
  const account = page.getByRole("navigation", { name: "Account" });
  await expect(account.getByRole("link", { name: /Security/ })).toHaveAttribute("href", "/me/security");
  await expect(page.getByRole("region", { name: "App" }).getByRole("link", { name: /Theme/ })).toHaveAttribute("href", "/me/theme");
  await expect(account.getByText("Verify once")).toHaveCount(0);
  for (const gone of ["Points", "Notifications", "Community", "Invite friends", "Soon", "Coming soon"]) await expect(page.getByText(gone, { exact: true })).toHaveCount(0);
  await expect(account.getByRole("link", { name: /Splashz for business/ })).toHaveAttribute("href", "/business");
  await expect(account.getByRole("link", { name: /Splashz for business/ }).getByText("New", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Change profile photo" })).toHaveAttribute("href", "/me/photo");
  await expect(page.getByRole("link", { name: /Get your .sns name/ })).toHaveAttribute("href", "/me/sns");
  await expect(page.getByText("Get your .sns name")).toBeVisible();
  await expect(page.getByText("Friends pay sky.sns instead of a 44-character address")).toBeVisible();
  await page.getByRole("button", { name: /Payment settings/ }).click();
  const pay = sheet(page, "Payment settings");
  await expect(pay.getByText("Daily limit")).toBeVisible();
  await expect(pay.getByText("Display currency")).toBeVisible();
  // Round 1: no Pay from Earn, Crypto details or Zeke's allowance rows, and the limit row doesn't point at verification.
  for (const gone of ["Pay from Earn", "Crypto details", "Zeke's allowance", "Soon"]) await expect(pay.getByText(gone, { exact: true })).toHaveCount(0);
  await expect(pay.getByRole("link", { name: /Daily limit/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("link", { name: /^More/ })).toHaveAttribute("href", "/more");
  await expect(page.getByText("Splashz never holds your money. Your wallet and keys are yours.")).toBeVisible();
});

test("display name: shown big with @handle · address under it; Edit name opens a checked sheet", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/me": { handle: "sky", displayName: "Sky" } });
  await page.goto("/me");
  await expect(page.getByText("Sky", { exact: true })).toBeVisible();
  await expect(page.getByText("@sky", { exact: true })).toBeVisible();
  await expect(page.getByText("CJgN…CX7T")).toBeVisible();

  await page.getByRole("button", { name: "Edit name" }).click();
  const s = sheet(page, "Your name");
  const input = s.getByRole("textbox", { name: "Your name" });
  await expect(input).toHaveValue("Sky");
  const save = s.getByRole("button", { name: "Save name" });
  // Same name: nothing to save.
  await expect(save).toBeDisabled();
  await input.fill("@sky");
  await expect(s.getByText("Leave out the @. Your @handle shows under your name.")).toBeVisible();
  await expect(save).toBeDisabled();
  await input.fill("   ");
  await expect(save).toBeDisabled();
  await input.fill("Sky Han");
  await expect(save).toBeEnabled();
  // The test wallet can't sign the "this is my wallet" message, so it says so.
  await save.click();
  await expect(s.getByRole("alert")).toBeVisible();
});

test("no @handle yet: claim one right here", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/me": { handle: null } });
  await page.goto("/me");
  await page.getByRole("button", { name: "Get your @handle" }).click();
  const s = sheet(page, "Choose your @handle");
  await s.getByRole("textbox", { name: "Handle" }).fill("ab");
  await expect(s.getByText("At least 3 characters.")).toBeVisible();
  await s.getByRole("textbox", { name: "Handle" }).fill("sky_e2e");
  await expect(s.getByRole("button", { name: "Claim @sky_e2e" })).toBeEnabled();
  await expect(page.getByText("Friends pay yourname.sns instead of a 44-character address")).toBeVisible();
});

test("What's next: a plain list of what's planned, no buttons, no dates", async ({ page }) => {
  await page.goto("/me");
  await page.getByRole("button", { name: /What's next/ }).click();
  const s = sheet(page, "What's next");
  const planned = s.getByRole("list", { name: "Planned" });
  await expect(planned.getByRole("listitem")).toHaveText(["Split the table", "Pay from Earn", "Verify once", "Zeke's allowance", "Splashz Card", "Swap"]);
  await expect(s.getByText("Dates aren't set. We'll tell you in the app when each one is ready.")).toBeVisible();
  await expect(planned.getByRole("link")).toHaveCount(0);
  await expect(planned.getByRole("button")).toHaveCount(0);
  await expect(s.getByText("Coming soon")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(s).toBeHidden();
});

test("change photo: downscaled and kept on the device, never uploaded", async ({ page }) => {
  await signIn(page);
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET") sent.push(`${r.method()} ${r.url()}`);
  });
  await page.goto("/me/photo");
  await expect(page.getByText(/never uploaded to Splashz or anyone else/)).toBeVisible();
  await expect(page.getByRole("img", { name: "Zeke, your default picture" })).toBeVisible();

  await page.getByLabel("Choose from library").setInputFiles({ name: "me.txt", mimeType: "text/plain", buffer: Buffer.from("hi") });
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Choose a photo");

  await page.getByLabel("Choose from library").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: PNG_1X1 });
  await expect(page.getByText("Photo saved on this phone")).toBeVisible();
  await expect(page.getByRole("img", { name: "Your profile photo" })).toBeVisible();
  const stored = await page.evaluate(() => localStorage.getItem("splash-avatar"));
  expect(stored).toMatch(/^data:image\/jpeg;base64,/);
  expect(stored!.length).toBeLessThan(200_000);
  expect(sent).toEqual([]);

  // The Me screen shows it too.
  await page.getByRole("link", { name: "Done" }).click();
  await expect(page).toHaveURL(/\/me$/);
  await expect(page.getByRole("img", { name: "Your profile photo" })).toBeVisible();

  await page.goto("/me/photo");
  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(page.getByText("Photo removed")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("splash-avatar"))).toBeNull();
  // Round 1: no "Use an NFT from my wallet" promise on this screen.
  await expect(page.getByText("Use an NFT from my wallet")).toHaveCount(0);
  await expect(page.getByText("Soon", { exact: true })).toHaveCount(0);
});

test(".sns: a link out to sns.id in a new tab; Splashz sells no names", async ({ page }) => {
  await page.goto("/me/sns");
  const out = page.getByRole("link", { name: /Open sns\.id/ });
  await expect(out).toHaveAttribute("href", "https://www.sns.id/");
  await expect(out).toHaveAttribute("target", "_blank");
  await expect(out).toHaveAttribute("rel", /noopener/);
  await expect(page.getByText(/Splashz doesn't sell names/)).toBeVisible();
  // The outside-site banner sits above the button.
  await expect(page.getByRole("note").filter({ hasText: "You're leaving Splashz" })).toContainText("sns.id is a separate site");
  // Checking your wallet for a name isn't built: labelled, no button.
  await expect(page.getByText("Bought a name?")).toBeVisible();
  await expect(page.getByText("Coming soon", { exact: true })).toBeVisible();
  await expect(page.getByRole("button")).toHaveCount(0);
});

test("verify once: coming soon, the real RM 1,500 cap, Start disabled, no ID fields", async ({ page }) => {
  await page.goto("/me/verify");
  await expect(page.getByRole("heading", { name: "Verify once", exact: true })).toBeVisible();
  await expect(page.getByText("Coming soon", { exact: true })).toBeVisible();
  await expect(page.getByText("Up to RM 1,500 a day")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start · coming soon" })).toBeDisabled();
  await expect(page.locator("input, textarea, select")).toHaveCount(0);
  await expect(page.getByText(/licensed payments partner/)).toBeVisible();
  // Stablecoin sends stay open; bank rails and the card need the check.
  await expect(page.getByRole("region", { name: "No ID needed" }).getByText("Send USDC and MYRC to anyone")).toBeVisible();
  await expect(page.getByRole("region", { name: "After you verify once" }).getByText("The Splashz Card")).toBeVisible();
});

// The three App rows added on 12 Dec: all real, none of them a stub.

test("the floating Ask Zeke switch is off by default and actually puts a button on screen", async ({ page }) => {
  await signIn(page);
  await page.goto("/me");

  const app = page.getByRole("region", { name: "App" });
  const toggle = app.getByRole("switch", { name: "Floating Ask Zeke" });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  // D47: off by default means nothing floats until it is asked for.
  await expect(page.getByRole("link", { name: "Ask Zeke" })).toHaveCount(1);

  // offsetWidth/offsetHeight, like the 44 px audit in shell.spec.ts, not
  // boundingBox: at deviceScaleFactor 3 the composited box comes back as
  // 43.99993896484375 for an element that is exactly 44 CSS pixels.
  const size = await toggle.evaluate((el) => [(el as HTMLElement).offsetWidth, (el as HTMLElement).offsetHeight]);
  expect(size[0]).toBeGreaterThanOrEqual(44);
  expect(size[1]).toBeGreaterThanOrEqual(44);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  // Now two: the one in the header and the floating one.
  await expect(page.getByRole("link", { name: "Ask Zeke" })).toHaveCount(2);

  // It follows you to other screens, and it opens Zeke.
  await page.goto("/more");
  await expect(page.getByRole("link", { name: "Ask Zeke" })).toHaveCount(2);

  // Not over the camera, and not on Zeke's own screen.
  await page.goto("/scan");
  await expect(page.getByRole("link", { name: "Ask Zeke" })).toHaveCount(0);
  await page.goto("/zeke");
  await expect(page.getByRole("link", { name: "Ask Zeke" })).toHaveCount(0);

  // And it turns back off.
  await page.goto("/me");
  await page.getByRole("region", { name: "App" }).getByRole("switch", { name: "Floating Ask Zeke" }).click();
  await page.goto("/more");
  await expect(page.getByRole("link", { name: "Ask Zeke" })).toHaveCount(1);
});

test("Customize home opens the widget sheet from Me, not only from Home", async ({ page }) => {
  await signIn(page);
  await page.goto("/me");
  await page.getByRole("button", { name: /Customize home/ }).click();
  await expect(sheet(page, "Edit widgets")).toBeVisible();
});

test("the Network row names the cluster in words, never the setting", async ({ page }) => {
  await signIn(page);
  await page.goto("/me");
  const app = page.getByRole("region", { name: "App" });
  // The e2e build runs on devnet (playwright.config.ts).
  await expect(app.getByText("Solana devnet", { exact: true })).toBeVisible();
  // It states where money settles; it does not offer to change it, because
  // the cluster is fixed at build time.
  await expect(app.getByRole("link", { name: /Network/ })).toHaveCount(0);
  await expect(app.getByRole("button", { name: /Network/ })).toHaveCount(0);
});
