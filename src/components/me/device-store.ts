"use client";

import { useCallback, useSyncExternalStore } from "react";
import { AVATAR_KEY, CRYPTO_DETAILS_KEY, isAvatarDataUrl, parseCryptoDetails, type CryptoDetails } from "@/components/me/profile";

// Settings kept on this device only (localStorage). Nothing here is sent to
// the server. Components re-render when a value changes, in this tab or another.

const EVENT = "splash-device-store";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Write (or remove with null). Throws if storage is full or blocked. */
export function writeDevice(key: string, value: string | null) {
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
  window.dispatchEvent(new Event(EVENT));
}

function useDeviceValue(key: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
}

/** "Crypto details": simple view (RM, plain words) or crypto view (tokens, addresses). */
export function useCryptoDetails(): [CryptoDetails, (v: CryptoDetails) => void] {
  const v = parseCryptoDetails(useDeviceValue(CRYPTO_DETAILS_KEY));
  const set = useCallback((next: CryptoDetails) => writeDevice(CRYPTO_DETAILS_KEY, next), []);
  return [v, set];
}

/** The profile photo, as a small data URL kept on this device. */
export function useAvatar(): string | null {
  const v = useDeviceValue(AVATAR_KEY);
  return isAvatarDataUrl(v) ? v : null;
}
