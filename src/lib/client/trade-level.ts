"use client";

import { useSyncExternalStore } from "react";

/** Asked once, on the first visit to Trade: how much futures experience. */
export const TRADE_LEVEL_KEY = "splashz-trade-level:v1";
export type TradeLevel = "new" | "experienced";

const listeners = new Set<() => void>();

function read(): TradeLevel | null {
  try {
    const v = localStorage.getItem(TRADE_LEVEL_KEY);
    return v === "new" || v === "experienced" ? v : null;
  } catch {
    return null;
  }
}

export function setTradeLevel(level: TradeLevel) {
  try {
    localStorage.setItem(TRADE_LEVEL_KEY, level);
  } catch {
    /* private mode: asked again next visit */
  }
  listeners.forEach((l) => l());
}

/** undefined while hydrating, null when never answered. */
export function useTradeLevel(): TradeLevel | null | undefined {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => undefined,
  );
}
