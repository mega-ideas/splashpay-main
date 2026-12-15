"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { applyPalette, currentPalette, fetchPrefs } from "@/lib/client/palette";
import { applyCurrency, currentCurrency } from "@/lib/client/currency";

/**
 * After sign-in, the saved theme, appearance and display currency follow the
 * user to this device: if they differ from what's showing, apply them (D56,
 * and the currency from Part 1 on 16 Dec 2026). Runs once per wallet, and
 * only when this browser already holds a wallet proof.
 */
export function PrefsSync() {
  const wallet = useSplashWallet();
  const { theme, setTheme } = useTheme();
  const done = useRef<string | null>(null);
  const address = wallet.authenticated ? wallet.address : null;

  useEffect(() => {
    if (!address || done.current === address) return;
    done.current = address;
    let live = true;
    void fetchPrefs(address).then((prefs) => {
      if (!live || !prefs) return;
      if (prefs.theme !== currentPalette()) applyPalette(prefs.theme);
      if (prefs.appearance !== theme) setTheme(prefs.appearance);
      // Null means they have never chosen, so this device's locale keeps
      // deciding rather than being overwritten with a default.
      if (prefs.displayCurrency && prefs.displayCurrency !== currentCurrency()) applyCurrency(prefs.displayCurrency);
    });
    return () => {
      live = false;
    };
    // theme is read once at sign-in, not followed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, setTheme]);

  return null;
}
