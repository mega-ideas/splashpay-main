"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  CURRENCY_COOKIE,
  CURRENCY_KEY,
  DEFAULT_DISPLAY_CURRENCY,
  FX_SCALE,
  currencyFromBrowser,
  isDisplayCurrency,
  senToDisplayMinor,
  type DisplayCurrency,
} from "@/lib/currency";
import { useJson } from "@/lib/client/hooks";

/**
 * The display currency, shared by every screen at once.
 *
 * Home and Assets both show the balance, so a chip tapped on one has to move
 * the other before the user gets there. That is what the subscription is for:
 * one store, every reader re-renders, no screen left in the old money.
 */

const EVENT = "splashz:currency";
let override: DisplayCurrency | null = null;

function read(): DisplayCurrency {
  if (override) return override;
  if (typeof window === "undefined") return DEFAULT_DISPLAY_CURRENCY;
  try {
    const saved = localStorage.getItem(CURRENCY_KEY);
    if (isDisplayCurrency(saved)) return saved;
  } catch {
    /* private mode: fall through to the locale */
  }
  return currencyFromBrowser();
}

function subscribe(cb: () => void): () => void {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** What this device is showing right now, outside React. */
export function currentCurrency(): DisplayCurrency {
  return read();
}

/** Save the choice on this device and tell every screen. */
export function applyCurrency(c: DisplayCurrency): void {
  if (typeof window === "undefined") return;
  override = c;
  try {
    localStorage.setItem(CURRENCY_KEY, c);
  } catch {
    /* private mode: it still applies for this visit */
  }
  // A cookie too, so the server can render the first paint in the right money
  // instead of flashing dollars. Not httpOnly: it is a display preference,
  // readable by the same script that sets it, and holds nothing private.
  try {
    document.cookie = `${CURRENCY_COOKIE}=${c}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVENT));
}

/** The currency this device is showing. Stable across screens. */
export function useDisplayCurrency(): DisplayCurrency {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_DISPLAY_CURRENCY);
}

export interface FxResponse {
  perUsdc: Partial<Record<DisplayCurrency, string>>;
  asOf: string;
  stale: boolean;
  source: "CoinGecko";
}

/**
 * Converts sen into whatever the user is looking at.
 *
 * Returns null for `minor` when the rate table has not arrived or is missing
 * this currency, so a screen shows "rate unavailable" rather than a number
 * built on a guessed rate. `ready` is what to branch on.
 */
export function useMoney() {
  const currency = useDisplayCurrency();
  const { data, error } = useJson<FxResponse>("/api/fx", { refreshMs: 60_000 });

  const perUsdc = data?.perUsdc?.[currency];
  const myrPerUsdc = data?.perUsdc?.MYR;

  const convert = useCallback(
    (sen: bigint | number | null | undefined): bigint | null => {
      if (sen === null || sen === undefined) return null;
      const s = typeof sen === "bigint" ? sen : BigInt(Math.trunc(sen));
      // Ringgit needs no rate at all: the ledger is already in it.
      if (currency === "MYR") return s;
      if (!perUsdc || !myrPerUsdc) return null;
      try {
        return senToDisplayMinor(s, BigInt(myrPerUsdc), BigInt(perUsdc), currency);
      } catch {
        return null;
      }
    },
    [currency, perUsdc, myrPerUsdc],
  );

  return useMemo(
    () => ({
      currency,
      convert,
      /** True once an amount can be shown in this currency. */
      ready: currency === "MYR" || Boolean(perUsdc && myrPerUsdc),
      asOf: data?.asOf ?? null,
      stale: data?.stale ?? false,
      error,
      /** Units of this currency per 1 USDC, for a screen that needs the rate itself. */
      perUsdc: perUsdc ? BigInt(perUsdc) : null,
      scale: FX_SCALE,
    }),
    [currency, convert, perUsdc, myrPerUsdc, data?.asOf, data?.stale, error],
  );
}
