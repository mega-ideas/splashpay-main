import { ed25519 } from "@noble/curves/ed25519.js";
import { getAddressDecoder } from "@solana/kit";
import type { APIRequestContext, Page } from "@playwright/test";
import { walletProof } from "./keys";

// The admin wallet for one test run. A fresh throwaway ed25519 key is made
// when playwright.config.ts loads; its public address goes into the test
// server's ADMIN_WALLETS and its secret stays in this process's memory
// (E2E_ADMIN_SECRET, inherited by the worker processes). Never written to
// disk, never holds money: it only signs the wallet-proof message.

export function e2eAdmin() {
  let hex = process.env.E2E_ADMIN_SECRET;
  if (!hex || !/^[0-9a-f]{64}$/.test(hex)) {
    hex = Buffer.from(ed25519.utils.randomSecretKey()).toString("hex");
    process.env.E2E_ADMIN_SECRET = hex;
  }
  const secret = Uint8Array.from(Buffer.from(hex, "hex"));
  const address = getAddressDecoder().decode(ed25519.getPublicKey(secret)) as string;
  const sign = (message: Uint8Array) => Buffer.from(ed25519.sign(message, secret)).toString("base64");
  const signText = (text: string) => sign(new TextEncoder().encode(text));
  return { address, sign, signText };
}

type Wallet = { address: string; sign: (m: Uint8Array) => string; signText: (t: string) => string };

/** Headers for an API call as this wallet. */
export const asWallet = (w: Wallet) => ({ "x-wallet-proof": walletProof(w) });

/**
 * "Sign in" in the browser as `w` (watch-only) with a wallet proof already
 * in this tab, so screens that need the proof work without a signing prompt.
 */
export async function signInWithProof(page: Page, w: Wallet) {
  const proof = walletProof(w);
  await page.addInitScript(
    ([address, value]) => {
      (window as unknown as Record<string, unknown>).__SPLASH_WATCH_WALLET__ = address;
      sessionStorage.setItem(`splashz-proof:v2:${address}`, value);
    },
    [w.address, proof] as const,
  );
}

/**
 * Is the test server using this run's admin wallet? A server reused from an
 * earlier local run (reuseExistingServer) has another run's ADMIN_WALLETS.
 */
export async function serverKnowsAdmin(request: APIRequestContext): Promise<boolean> {
  const r = await request.get("/api/admin/shops", { headers: asWallet(e2eAdmin()) });
  return r.status() === 200;
}
