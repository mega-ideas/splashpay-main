"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** True after hydration, false during SSR (no setState-in-effect needed). */
export function useHydrated(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}

/** Read a storage value without a hydration mismatch. */
export function useStored(kind: "local" | "session", key: string): string | null {
  return useSyncExternalStore(
    noop,
    () => (kind === "local" ? localStorage : sessionStorage).getItem(key),
    () => null,
  );
}
