"use client";

import { useState } from "react";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useStored } from "@/lib/client/storage";
import { SplashScreen } from "./splash-screen";
import { Welcome } from "./welcome";

/** Set for this visit when someone picks "Look around first". */
export const BROWSE_KEY = "splashz-browse:v1";

export function rememberBrowsing() {
  try {
    sessionStorage.setItem(BROWSE_KEY, "1");
  } catch {
    /* private mode: Welcome may show again on the next load */
  }
}

/**
 * Home only (table QR links under /m/ never see this): the loading screen
 * while sign-in starts, then Welcome for anyone signed out who hasn't chosen
 * to look around this visit. Nothing shows when sign-in isn't set up here.
 */
export function WelcomeGate() {
  const wallet = useSplashWallet();
  const browsingStored = useStored("session", BROWSE_KEY) === "1";
  const [browsing, setBrowsing] = useState(false);
  if (!wallet.configured) return null;
  if (!wallet.ready) return <SplashScreen />;
  if (wallet.authenticated || browsing || browsingStored) return null;
  return (
    <Welcome
      configured
      onStart={wallet.login}
      onBrowse={() => {
        rememberBrowsing();
        setBrowsing(true);
      }}
    />
  );
}
