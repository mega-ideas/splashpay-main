import { test, expect, signIn, signInWithCachedProof, fakeApi, json, NOW } from "./fixtures/api";
import { AISYAH_WALLET, E2E_WALLET } from "./fixtures/addresses";
import { amount, sheet } from "./fixtures/ui";

const found = (handle: string, address: string) => ({ handle, address });

function built(firstTime: boolean) {
  return {
    wire: "AAAA",
    simulation: { ok: true, error: null },
    to: { handle: "aisyah", address: AISYAH_WALLET },
    symbol: "USDC",
    decimals: 6,
    // RM 10 at 4.19 = 2.386634 USDC.
    amountBase: "2386634",
    amountSen: "1000",
    firstTime,
    createsAccount: firstTime,
    priceAsOf: NOW(),
  };
}

async function typeAmount(page: import("@playwright/test").Page, keys: string[]) {
  const pad = page.getByRole("group", { name: "Amount keypad" });
  for (const k of keys) await pad.getByRole("button", { name: k, exact: true }).click();
}

test("signed out: asks to sign in, says it isn't set up here", async ({ page }) => {
  await page.goto("/send");
  await expect(page.getByRole("heading", { name: "Sign in to send" })).toBeVisible();
  await expect(page.getByText(/Sign-in isn't set up on this deployment/)).toBeVisible();
});

test("send to @handle: lookup, keypad, first-time check, and the test wallet can't sign", async ({ page }) => {
  await signInWithCachedProof(page);
  let body: Record<string, unknown> | null = null;
  await fakeApi(page, {
    "/api/handles/*": (route) =>
      route.request().url().endsWith("/aisyah") ? json(route, found("aisyah", AISYAH_WALLET)) : json(route, { error: "No Splashz user with that handle." }, 404),
    "/api/send/build": async (route) => {
      body = route.request().postDataJSON();
      await json(route, built(true));
    },
  });
  await page.goto("/send");
  await expect(page.getByText("Friends can send to you at")).toContainText("@sky");

  const review = page.getByRole("button", { name: "Review" });
  await expect(review).toBeDisabled();

  const to = page.getByRole("textbox", { name: "Send to @handle" });
  await to.fill("nobody");
  await expect(page.getByText("Not found")).toBeVisible();

  // Tapping a contact picks them: the To card, with Change to Recipients.
  await page.getByRole("list", { name: "People you've sent to" }).getByRole("button", { name: "@aisyah" }).click();
  const card = page.getByRole("region", { name: "To", exact: true });
  await expect(card).toContainText("@aisyah");
  await expect(card).toContainText(`Splashz user · ··${AISYAH_WALLET.slice(-4)}`);
  await expect(card.getByRole("link", { name: "Change" })).toHaveAttribute("href", "/recipients");

  await typeAmount(page, ["1", "0"]);
  await expect(amount(page, "RM 10.00")).toBeVisible();
  // RM 10 / 4.19 = 2.386634 USDC, shown to 2 places, next to what's available.
  await expect(page.getByText("≈ 2.39 USDC · 25.00 USDC available")).toBeVisible();
  // Change keeps the amount for the way back.
  await expect(card.getByRole("link", { name: "Change" })).toHaveAttribute("href", "/recipients?rm=10.00");
  await expect(review).toBeEnabled();
  await review.click();

  // The sheet opens once the build has answered, so the request has been sent by then.
  const s = sheet(page, "Send");
  await expect(amount(s, "RM 10.00")).toBeVisible();
  expect(body).toEqual({ from: E2E_WALLET, to: "aisyah", symbol: "USDC", amountSen: "1000" });
  await expect(s.getByText("First time sending to @aisyah")).toBeVisible();
  await expect(s.getByText(AISYAH_WALLET.slice(-6), { exact: true })).toBeVisible();
  await expect(s.getByText(/Opens their USDC account/)).toBeVisible();
  // No button until the address is checked.
  await expect(s.getByRole("button", { name: "Send to @aisyah" })).toHaveCount(0);
  await expect(s.getByText("Tick the box once you've checked")).toBeVisible();
  await s.getByRole("checkbox", { name: "I checked the address" }).check();
  await expect(s.getByText("Address checked")).toBeVisible();

  await s.getByRole("button", { name: "Send to @aisyah" }).click();
  await expect(s.getByRole("alert")).toContainText("no money moved");
});

test("a repeat recipient needs no tick", async ({ page }) => {
  await signInWithCachedProof(page);
  await fakeApi(page, {
    "/api/handles/*": (route) => json(route, found("aisyah", AISYAH_WALLET)),
    "/api/send/build": (route) => json(route, built(false)),
  });
  await page.goto("/send");
  await page.getByRole("textbox", { name: "Send to @handle" }).fill("aisyah");
  await expect(page.getByText("Splashz user", { exact: true })).toBeVisible();
  await typeAmount(page, ["1", "0"]);
  await page.getByRole("button", { name: "Review" }).click();
  const s = sheet(page, "Send");
  await expect(s.getByText("You've sent to @aisyah before")).toBeVisible();
  await expect(s.getByRole("button", { name: "Send to @aisyah" })).toBeEnabled();
});

test("more than the balance can't be reviewed", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/handles/*": (route) => json(route, found("aisyah", AISYAH_WALLET)) });
  await page.goto("/send");
  await page.getByRole("textbox", { name: "Send to @handle" }).fill("aisyah");
  await expect(page.getByText("Splashz user", { exact: true })).toBeVisible();
  await typeAmount(page, ["5", "0", "0"]);
  await expect(page.getByText("More than your 25.00 USDC")).toBeVisible();
  await expect(page.getByRole("button", { name: "Review" })).toBeDisabled();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(amount(page, "RM 5.00")).toBeVisible();
  await expect(page.getByRole("button", { name: "Review" })).toBeEnabled();
});

test("sending to yourself is blocked", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/handles/*": (route) => json(route, found("sky", E2E_WALLET)) });
  await page.goto("/send");
  await page.getByRole("textbox", { name: "Send to @handle" }).fill("sky");
  await expect(page.getByText("That's you")).toBeVisible();
  await typeAmount(page, ["1"]);
  await expect(page.getByRole("button", { name: "Review" })).toBeDisabled();
});

test("prefilled from ?to=&rm=&token=: the To card, the amount, and Review ready", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/handles/*": (route) => json(route, found("aisyah", AISYAH_WALLET)) });
  await page.goto("/send?to=aisyah&rm=10.00&token=USDC");
  await expect(page.getByRole("region", { name: "To", exact: true })).toContainText("@aisyah");
  await expect(amount(page, "RM 10.00")).toBeVisible();
  await expect(page.getByText("≈ 2.39 USDC · 25.00 USDC available")).toBeVisible();
  await expect(page.getByRole("button", { name: "Review" })).toBeEnabled();
  await expect(page.getByRole("region", { name: "To", exact: true }).getByRole("link", { name: "Change" })).toHaveAttribute("href", "/recipients?rm=10.00&token=USDC");
});

test("bad prefill values are dropped, not guessed", async ({ page }) => {
  await signIn(page);
  await page.goto("/send?rm=1e9&token=DOGE");
  await expect(amount(page, "RM 0.00")).toBeVisible();
  await expect(page.getByText(/USDC available/)).toBeVisible();
});

test("send to: Splashz user now, a bank account by DuitNow is coming soon", async ({ page }) => {
  await signIn(page);
  await page.goto("/send");
  const choice = page.getByRole("radiogroup", { name: "Send to" });
  await expect(choice.getByRole("radio", { name: /Splashz user to Splashz user/ })).toHaveAttribute("aria-checked", "true");
  const bank = choice.getByRole("radio", { name: /Malaysian bank account/ });
  await expect(bank).toHaveAttribute("aria-disabled", "true");
  await expect(bank).toContainText("Coming soon");
  await expect(bank).toContainText("licensed payments partner");
});

test("claiming a @handle: rules shown as you type, signing needed", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { "/api/me": { handle: null } });
  await page.goto("/send");
  await page.getByRole("button", { name: /Get your @handle/ }).click();
  const s = sheet(page, "Choose your @handle");
  const input = s.getByRole("textbox", { name: "Handle" });

  await input.fill("support");
  await expect(s.getByRole("button", { name: "Claim" })).toBeDisabled();
  await expect(s.getByText(/reserved|taken|can't/i)).toBeVisible();

  await input.fill("Sky_E2E");
  await expect(input).toHaveValue("sky_e2e");
  await s.getByRole("button", { name: "Claim @sky_e2e" }).click();
  await expect(s.getByRole("alert")).toContainText("watch-only test wallet");
});
