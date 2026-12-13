"use client";

import { CARD_KEY, DEFAULT_PALETTE, PALETTE_KEY, isCardColor, isPalette, type CardColor, type Palette, type Prefs } from "@/lib/prefs";
import { cachedProofHeaders } from "@/lib/client/wallet-proof";

/** The theme on <html> right now (the boot script set it before paint). */
export function currentPalette(): Palette {
  if (typeof document === "undefined") return DEFAULT_PALETTE;
  const p = document.documentElement.dataset.palette;
  return isPalette(p) ? p : DEFAULT_PALETTE;
}

/**
 * Sets the theme on <html> and saves it on this device. With `animate`, the
 * change cross-fades through a view transition where the browser has one and
 * the user hasn't asked for reduced motion.
 */
export function applyPalette(p: Palette, opts: { animate?: boolean } = {}): void {
  if (typeof document === "undefined") return;
  try {
    localStorage.setItem(PALETTE_KEY, p);
  } catch {
    /* private mode: the theme still applies for this visit */
  }
  if (document.documentElement.dataset.palette === p) return;
  const set = () => document.documentElement.setAttribute("data-palette", p);
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (opts.animate && !reduce && typeof doc.startViewTransition === "function") doc.startViewTransition(set);
  else set();
}

/** The card colour on <html> right now, or null while the card follows the theme. */
export function currentCardColor(): CardColor | null {
  if (typeof document === "undefined") return null;
  const c = document.documentElement.dataset.card;
  return isCardColor(c) ? c : null;
}

/**
 * Puts the chosen card colour on <html> and saves it on this device, so Home's
 * balance card can wear it on the next load without fetching prefs - which
 * would need a wallet proof, and a colour is not worth a signing prompt.
 * Passing null puts the card back to following the theme.
 */
export function applyCardColor(c: CardColor | null): void {
  if (typeof document === "undefined") return;
  try {
    if (c) localStorage.setItem(CARD_KEY, c);
    else localStorage.removeItem(CARD_KEY);
  } catch {
    /* private mode: the colour still applies for this visit */
  }
  if (c) document.documentElement.setAttribute("data-card", c);
  else document.documentElement.removeAttribute("data-card");
}

/**
 * Saves prefs for the signed-in wallet when this browser already has a wallet
 * proof; never asks to sign just for a look. Returns the saved prefs, or null
 * if nothing was sent or the server said no.
 */
export async function patchPrefs(wallet: string | null, patch: Partial<Record<keyof Prefs, unknown>> & { cardWaitlist?: true }, proof?: string): Promise<Prefs | null> {
  const headers = proof ? { "x-wallet-proof": proof } : cachedProofHeaders(wallet);
  if (!wallet || !("x-wallet-proof" in headers)) return null;
  try {
    const r = await fetch("/api/me/prefs", { method: "PATCH", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(patch), cache: "no-store" });
    return r.ok ? ((await r.json()) as Prefs) : null;
  } catch {
    return null;
  }
}

/** The signed-in wallet's saved prefs, or null without a cached proof. */
export async function fetchPrefs(wallet: string | null): Promise<Prefs | null> {
  const headers = cachedProofHeaders(wallet);
  if (!wallet || !("x-wallet-proof" in headers)) return null;
  try {
    const r = await fetch("/api/me/prefs", { headers, cache: "no-store" });
    return r.ok ? ((await r.json()) as Prefs) : null;
  } catch {
    return null;
  }
}
