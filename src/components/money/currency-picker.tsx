"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Check, CaretDown } from "@/components/icons";
import { Sheet } from "@/components/glass/sheet";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { applyCurrency, useDisplayCurrency } from "@/lib/client/currency";
import { patchPrefs } from "@/lib/client/palette";
import { useHydrated } from "@/lib/client/storage";
import { CURRENCY_NAME, CURRENCY_SYMBOL, DISPLAY_CURRENCIES, type DisplayCurrency } from "@/lib/currency";
import { SHEET_SPRING } from "@/lib/motion";
import { cn } from "@/lib/cn";

/**
 * Picking what money the app shows (Part 1, 16 Dec 2026).
 *
 * This replaced the MYR/USD switch that sat on Home and Assets. Two hardcoded
 * currencies is a statement about who the app is for, and the wallet holds
 * USDC either way, so the switch became twelve currencies behind one chip.
 */

export function CurrencyList({ onPicked }: { onPicked?: () => void }) {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const current = useDisplayCurrency();

  function pick(c: DisplayCurrency) {
    applyCurrency(c);
    // Saved for the signed-in wallet when this browser already holds a proof;
    // a display preference never asks anyone to sign.
    void patchPrefs(address, { displayCurrency: c });
    onPicked?.();
  }

  return (
    <div role="radiogroup" aria-label="Show amounts in" className="flex flex-col">
      {DISPLAY_CURRENCIES.map((c) => {
        const on = c === current;
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => pick(c)}
            className="press flex min-h-[56px] items-center gap-3 rounded-2xl px-3 text-left"
          >
            <span
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-full text-[15px] font-bold"
              style={{ background: "var(--surface)", color: "var(--ink)" }}
            >
              {CURRENCY_SYMBOL[c]}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-ink">{c}</span>
              <span className="block truncate text-[12.5px] text-sub">{CURRENCY_NAME[c]}</span>
            </span>
            {on ? (
              <motion.span
                layoutId="currency-tick"
                transition={SHEET_SPRING}
                className="btn-primary grid size-8 shrink-0 place-items-center rounded-full"
              >
                <Check size={16} weight="bold" />
              </motion.span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * The chip that opens the picker. Sits where the MYR/USD switch used to, and
 * says the current currency so the balance beside it is never ambiguous.
 */
export function CurrencyChip({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const current = useDisplayCurrency();
  const mounted = useHydrated();

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Show amounts in - ${mounted ? current : ""}`.trim()}
        className={cn(
          "press flex min-h-11 items-center gap-1 rounded-full px-3 text-[12.5px] font-semibold text-ink",
          className,
        )}
        style={{ background: "var(--surface)" }}
      >
        {/* Hidden until hydrated: the server has no localStorage, so printing
            a currency here before the store is read would flash the wrong one. */}
        <span className={mounted ? undefined : "opacity-0"}>{mounted ? current : "···"}</span>
        <CaretDown size={13} weight="bold" aria-hidden="true" className="text-sub" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Show amounts in">
        <p className="px-3 pb-1 text-[13px] text-sub">
          Your money stays the same. This only changes what it is counted in on screen.
        </p>
        <CurrencyList onPicked={() => setOpen(false)} />
        <p className="px-3 pb-2 pt-3 text-[12px] text-sub">Rates by CoinGecko</p>
      </Sheet>
    </>
  );
}
