import type { Page } from "@playwright/test";
import { test, expect, fakeApi, signIn, json } from "./fixtures/api";
import { AISYAH_WALLET, E2E_WALLET, HATA_DEPOSIT } from "./fixtures/addresses";
import { throwawayWallet, walletProof } from "./fixtures/keys";

const RAVI_WALLET = "GJfHjE4qit2XcXzza8AUsmPS6n7bhW6H2MSsBW8T2cEj";

/**
 * Pretend this tab already proved the wallet (as after any earlier signature).
 * The signature is junk: only the faked routes below ever see it.
 */
async function cachedProof(page: Page, wallet = E2E_WALLET) {
  await page.addInitScript((w) => {
    sessionStorage.setItem(`splashz-proof:v2:${w}`, btoa(JSON.stringify({ wallet: w, issuedAt: new Date().toISOString(), signature: "AA==" })));
  }, wallet);
}

const assessment = (over: Record<string, unknown> = {}) => ({
  handle: "ravi_k",
  address: RAVI_WALLET,
  isMe: false,
  firstTime: true,
  lookalike: null,
  handleMoved: null,
  ...over,
});

test("signed out: asks to sign in, says it isn't set up here", async ({ page }) => {
  await page.goto("/recipients");
  await expect(page.getByRole("heading", { name: "Sign in to see your recipients" })).toBeVisible();
  await expect(page.getByText("Sign-in isn't available right now. Try again in a few minutes.")).toBeVisible();
});

test("recipients: contacts open Send prefilled; exchanges need a signature; no bank promise", async ({ page }) => {
  await signIn(page);
  await page.goto("/recipients");
  const contacts = page.getByRole("list", { name: "Splashz contacts" });
  const aisyah = contacts.getByRole("link", { name: "Send to @aisyah" });
  await expect(aisyah).toHaveAttribute("href", "/send?to=aisyah");
  await expect(contacts).toContainText(`Sent before · Splashz user · ··${AISYAH_WALLET.slice(-4)}`);

  await expect(page.getByRole("link", { name: /Add recipient/ })).toHaveAttribute("href", "/recipients/new");
  // Round 1: bank payouts aren't offered, so nothing says DuitNow or Coming soon.
  await expect(page.getByText("Pay a bank account by DuitNow")).toHaveCount(0);
  await expect(page.getByText("Coming soon", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/Malaysian bank accounts/)).toHaveCount(0);

  // The watch-only test wallet can't sign the "it's me" message.
  await page.getByRole("button", { name: "Confirm it's you to see saved recipients" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "watch-only test wallet" })).toBeVisible();
});

test("with a proven wallet: saved contacts and my exchange accounts load without asking", async ({ page }) => {
  await signIn(page);
  await cachedProof(page);
  let proofHeader: string | undefined;
  await fakeApi(page, {
    "/api/contacts": (route) => {
      proofHeader = route.request().headers()["x-wallet-proof"];
      return json(route, {
        items: [
          { handle: "ravi_k", address: RAVI_WALLET, saved: true, sentBefore: false },
          { handle: "aisyah", address: AISYAH_WALLET, saved: false, sentBefore: true },
        ],
        includesSaved: true,
      });
    },
    "/api/cash-out/accounts": {
      items: [{ id: "ex1", exchange: "hata", address: HATA_DEPOSIT, last4: HATA_DEPOSIT.slice(-4), memo: null, accepts: ["USDC"], firstSendDone: false }],
    },
  });
  await page.goto("/recipients");
  await expect(page.getByRole("link", { name: "Send to @ravi_k" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Splashz contacts" })).toContainText("Saved · Splashz user");
  expect(proofHeader).toBeTruthy();

  const mine = page.getByRole("list", { name: "My exchange accounts" });
  await expect(mine.getByRole("link", { name: /My Hata/ })).toHaveAttribute("href", "/cash-out");
  await expect(mine).toContainText(`··${HATA_DEPOSIT.slice(-4)} · RM to bank or Touch 'n Go`);
  await expect(page.getByRole("button", { name: "Confirm it's you to see saved recipients" })).toHaveCount(0);
  // Saved contacts can be renamed; sent-only ones can't.
  await expect(page.getByRole("button", { name: "Rename @ravi_k" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Rename @aisyah" })).toHaveCount(0);
});

test("a nickname is the main line, the @handle under it; Rename saves with the proof", async ({ page }) => {
  await signIn(page);
  await cachedProof(page);
  let patched: Record<string, unknown> | null = null;
  await fakeApi(page, {
    "/api/contacts": (route) => {
      if (route.request().method() === "PATCH") {
        patched = route.request().postDataJSON();
        return json(route, { contact: { address: RAVI_WALLET, nickname: "Ravi (work)" } });
      }
      return json(route, { items: [{ handle: "ravi_k", address: RAVI_WALLET, nickname: "Ravi", saved: true, sentBefore: true }], includesSaved: true });
    },
    "/api/cash-out/accounts": { items: [] },
  });
  await page.goto("/recipients");
  const row = page.getByRole("link", { name: "Send to @ravi_k" });
  await expect(row).toContainText("Ravi");
  await expect(row).toContainText("@ravi_k · Saved · Splashz user");

  await page.getByRole("button", { name: "Rename @ravi_k" }).click();
  const s = page.getByRole("dialog", { name: "Name @ravi_k" });
  const input = s.getByRole("textbox", { name: "Nickname" });
  await expect(input).toHaveValue("Ravi");
  await expect(input).toHaveAttribute("maxlength", "40");
  await input.fill("Ravi (work)");
  await s.getByRole("button", { name: "Save name" }).click();
  await expect(s).toBeHidden();
  expect(patched).toEqual({ address: RAVI_WALLET, nickname: "Ravi (work)" });
});

test("from Send's Change: picking someone hands the amount and token back", async ({ page }) => {
  await signIn(page);
  await page.goto("/recipients?rm=10.00&token=USDC");
  await expect(page.getByRole("link", { name: "Send to @aisyah" })).toHaveAttribute("href", "/send?to=aisyah&rm=10.00&token=USDC");
  await expect(page.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/send");
});

test("add recipient: lookup, first-time warning, tick, and the test wallet can't sign", async ({ page }) => {
  await signIn(page);
  let checkUrl = "";
  await fakeApi(page, {
    "/api/handles/*": (route) =>
      route.request().url().endsWith("/ravi_k") ? json(route, { handle: "ravi_k", address: RAVI_WALLET }) : json(route, { error: "No Splashz user with that handle." }, 404),
    "/api/contacts/check": (route) => {
      checkUrl = route.request().url();
      return json(route, assessment());
    },
  });
  await page.goto("/recipients/new");

  const input = page.getByRole("textbox", { name: "Splashz @handle" });
  await input.fill("nobody");
  await expect(page.getByText(/Not found/)).toBeVisible();

  await input.fill("@Ravi_K");
  await expect(input).toHaveValue("ravi_k");
  await expect(page.getByText(`Splashz user · wallet ··${RAVI_WALLET.slice(-4)}`)).toBeVisible();
  await expect(page.getByText(`First time with @ravi_k. Ask them to confirm their wallet ends in ··${RAVI_WALLET.slice(-4)} before you save.`)).toBeVisible();
  const url = new URL(checkUrl);
  expect(url.searchParams.get("wallet")).toBe(E2E_WALLET);
  expect(url.searchParams.get("handle")).toBe("ravi_k");

  const save = page.getByRole("button", { name: "Save recipient" });
  await expect(save).toBeDisabled();
  await page.getByRole("checkbox", { name: "I checked it's really them" }).check();
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByRole("alert").filter({ hasText: "watch-only test wallet" })).toBeVisible();
});

test("add recipient: saves with the proof and offers Send", async ({ page }) => {
  await signIn(page);
  await cachedProof(page);
  let body: Record<string, unknown> | null = null;
  await fakeApi(page, {
    "/api/handles/*": (route) => json(route, { handle: "ravi_k", address: RAVI_WALLET }),
    "/api/contacts/check": assessment(),
    "/api/contacts": (route) => {
      if (route.request().method() !== "POST") return json(route, { items: [], includesSaved: true });
      body = route.request().postDataJSON();
      return json(route, { contact: { handle: "ravi_k", address: RAVI_WALLET, saved: true, sentBefore: false } }, 201);
    },
  });
  await page.goto("/recipients/new");
  await page.getByRole("textbox", { name: "Splashz @handle" }).fill("ravi_k");
  await page.getByRole("checkbox", { name: "I checked it's really them" }).check();
  await page.getByRole("button", { name: "Save recipient" }).click();
  await expect(page.getByRole("heading", { name: "@ravi_k is saved" })).toBeVisible();
  expect(body).toEqual({ handle: "ravi_k", acknowledged: true });
  await expect(page.getByRole("link", { name: "Send to @ravi_k" })).toHaveAttribute("href", "/send?to=ravi_k");
});

test("add recipient: an optional nickname goes with the save", async ({ page }) => {
  await signIn(page);
  await cachedProof(page);
  let body: Record<string, unknown> | null = null;
  await fakeApi(page, {
    "/api/handles/*": (route) => json(route, { handle: "ravi_k", address: RAVI_WALLET }),
    "/api/contacts/check": assessment(),
    "/api/contacts": (route) => {
      if (route.request().method() !== "POST") return json(route, { items: [], includesSaved: true });
      body = route.request().postDataJSON();
      return json(route, { contact: { handle: "ravi_k", address: RAVI_WALLET, nickname: "Abang Ravi", saved: true, sentBefore: false } }, 201);
    },
  });
  await page.goto("/recipients/new");
  await page.getByRole("textbox", { name: "Splashz @handle" }).fill("ravi_k");
  await page.getByRole("textbox", { name: "Nickname (optional)" }).fill("  Abang Ravi ");
  await page.getByRole("checkbox", { name: "I checked it's really them" }).check();
  await page.getByRole("button", { name: "Save recipient" }).click();
  await expect(page.getByRole("heading", { name: "Abang Ravi (@ravi_k) is saved" })).toBeVisible();
  expect(body).toEqual({ handle: "ravi_k", acknowledged: true, nickname: "Abang Ravi" });
});

test("add recipient: a lookalike of someone you know gets a red warning", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, {
    "/api/handles/*": (route) => json(route, { handle: "a1syah", address: RAVI_WALLET }),
    "/api/contacts/check": assessment({ handle: "a1syah", lookalike: { handle: "aisyah", address: AISYAH_WALLET } }),
  });
  await page.goto("/recipients/new");
  await page.getByRole("textbox", { name: "Splashz @handle" }).fill("a1syah");
  await expect(page.getByText(/This looks like @aisyah/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Save recipient" })).toBeDisabled();
});

test("add recipient: a wallet that copies the end of a known one is shown side by side", async ({ page }) => {
  // Same last 4 as Aisyah's wallet, which is all the ··last4 label shows.
  const poison = (AISYAH_WALLET[0] === "J" ? "K" : "J") + "z".repeat(AISYAH_WALLET.length - 5) + AISYAH_WALLET.slice(-4);
  await signIn(page);
  await fakeApi(page, {
    "/api/handles/*": (route) => json(route, { handle: "aisyah_", address: poison }),
    "/api/contacts/check": assessment({ handle: "aisyah_", address: poison, lookalike: { handle: "aisyah", address: AISYAH_WALLET } }),
  });
  await page.goto("/recipients/new");
  await page.getByRole("textbox", { name: "Splashz @handle" }).fill("aisyah_");
  await expect(page.getByText(/This looks like @aisyah/)).toBeVisible();
  const compare = page.getByRole("group", { name: "Compare the two addresses" });
  await expect(compare).toContainText("@aisyah_'s wallet");
  await expect(compare).toContainText("@aisyah's wallet");
  await expect(compare.getByLabel(poison)).toBeVisible();
  await expect(compare.getByLabel(AISYAH_WALLET)).toBeVisible();
  await expect(compare).toContainText("Same end. The underlined middle is different.");
  // The matching end is dimmed, the different middle is marked.
  const pasted = compare.getByLabel(poison);
  expect((await pasted.locator('[data-part="different"]').allTextContents()).join("")).toBe(poison.slice(0, -4));
  expect((await pasted.locator('[data-part="same"]').allTextContents()).join("")).toBe(AISYAH_WALLET.slice(-4));
  await expect(page.getByRole("button", { name: "Save recipient" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "I checked it's really them" }).check();
  await expect(page.getByRole("button", { name: "Save recipient" })).toBeEnabled();
});

test("add recipient: a name-only lookalike has no address comparison", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, {
    "/api/handles/*": (route) => json(route, { handle: "a1syah", address: RAVI_WALLET }),
    "/api/contacts/check": assessment({ handle: "a1syah", lookalike: { handle: "aisyah", address: AISYAH_WALLET } }),
  });
  await page.goto("/recipients/new");
  await page.getByRole("textbox", { name: "Splashz @handle" }).fill("a1syah");
  await expect(page.getByText(/This looks like @aisyah/)).toBeVisible();
  await expect(page.getByRole("group", { name: "Compare the two addresses" })).toHaveCount(0);
});

test("add recipient: someone already known needs no tick; yourself can't be added", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, {
    "/api/handles/*": (route) =>
      route.request().url().endsWith("/sky") ? json(route, { handle: "sky", address: E2E_WALLET }) : json(route, { handle: "aisyah", address: AISYAH_WALLET }),
    "/api/contacts/check": (route) =>
      new URL(route.request().url()).searchParams.get("handle") === "sky"
        ? json(route, assessment({ handle: "sky", address: E2E_WALLET, isMe: true, firstTime: false }))
        : json(route, assessment({ handle: "aisyah", address: AISYAH_WALLET, firstTime: false })),
  });
  await page.goto("/recipients/new");
  const input = page.getByRole("textbox", { name: "Splashz @handle" });
  await input.fill("aisyah");
  await expect(page.getByText(`Splashz user · wallet ··${AISYAH_WALLET.slice(-4)}`)).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save recipient" })).toBeEnabled();

  await input.fill("sky");
  await expect(page.getByText("That's you. You can't add yourself.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save recipient" })).toBeDisabled();
});

// The real server and database, no browser fakes: throwaway keys sign the
// wallet proofs. Saving pins the wallet the handle points to right now.
test("server: save a recipient, then list it only with the proof", async ({ request }) => {
  const me = throwawayWallet();
  const friend = throwawayWallet();
  const friendHandle = `rc${Date.now().toString(36).slice(-8)}`;
  const mine = { "x-wallet-proof": walletProof(me) };

  const claim = await request.post("/api/me/handle", { headers: { "x-wallet-proof": walletProof(friend) }, data: { handle: friendHandle } });
  expect(claim.status()).toBe(200);

  expect((await request.post("/api/contacts", { data: { handle: friendHandle } })).status()).toBe(401);

  // A first-time recipient needs the "I checked it's really them" tick.
  const unticked = await request.post("/api/contacts", { headers: mine, data: { handle: friendHandle } });
  expect(unticked.status()).toBe(409);

  const saved = await request.post("/api/contacts", { headers: mine, data: { handle: friendHandle, acknowledged: true } });
  expect(saved.status()).toBe(201);
  expect((await saved.json()).contact).toEqual({ handle: friendHandle, address: friend.address, nickname: null, saved: true, sentBefore: false });

  // Saving again is fine and keeps one row.
  expect((await request.post("/api/contacts", { headers: mine, data: { handle: friendHandle, acknowledged: true } })).status()).toBe(201);

  const listed = await request.get(`/api/contacts?wallet=${me.address}`, { headers: mine });
  expect(await listed.json()).toEqual({ items: [{ handle: friendHandle, address: friend.address, nickname: null, saved: true, sentBefore: false }], includesSaved: true });

  // A nickname: trimmed, private to me, and too-long names are refused.
  const renamed = await request.patch("/api/contacts", { headers: mine, data: { address: friend.address, nickname: "  Kak Friend " } });
  expect(await renamed.json()).toEqual({ contact: { address: friend.address, nickname: "Kak Friend" } });
  expect((await request.patch("/api/contacts", { headers: mine, data: { address: friend.address, nickname: "x".repeat(41) } })).status()).toBe(400);
  expect((await request.patch("/api/contacts", { data: { address: friend.address, nickname: "x" } })).status()).toBe(401);

  // Without the proof, saved contacts stay private.
  const anon = await request.get(`/api/contacts?wallet=${me.address}`);
  expect(await anon.json()).toEqual({ items: [], includesSaved: false });
});

test("add recipient: Splashz users only, no bank tab (round 1)", async ({ page }) => {
  await signIn(page);
  await page.goto("/recipients/new");
  await expect(page.getByRole("tablist", { name: "Recipient type" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Malaysian bank" })).toHaveCount(0);
  await expect(page.getByText("Coming soon", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: /handle/i })).toBeVisible();
});
