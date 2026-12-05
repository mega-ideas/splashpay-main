import { WarningCircle } from "@phosphor-icons/react";
import { clockTime } from "@/lib/market";

/**
 * "Price data by CoinGecko" with the time of the prices. When CoinGecko
 * couldn't be reached and these are the last good prices, it says so.
 */
export function PriceSource({ asOf, stale }: { asOf: string | null; stale: boolean }) {
  if (stale && asOf) {
    return (
      <p role="status" className="flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-[13px] font-semibold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
        <WarningCircle size={18} weight="fill" className="shrink-0" />
        <span>
          Last good prices from {clockTime(asOf)}. CoinGecko isn&apos;t answering right now. Price data by CoinGecko
        </span>
      </p>
    );
  }
  return (
    <p className="text-center text-[13px] text-sub">
      Price data by CoinGecko{asOf ? ` · as of ${clockTime(asOf)}` : ""}
    </p>
  );
}
