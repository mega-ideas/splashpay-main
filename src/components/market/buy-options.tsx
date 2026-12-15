"use client";

import { ArrowSquareOut, Bank, Eye } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { PillButton } from "@/components/glass/pill-button";
import { JUPITER_SWAP_URL } from "@/lib/market";
import { cn } from "@/lib/cn";

const PILL = "press inline-flex items-center justify-center gap-2 rounded-full font-semibold select-none min-h-14 px-6 text-[17px] w-full";

/**
 * Where to buy a coin, on the coin page: two choices.
 * - Buy on Jupiter: anything with a Solana mint CoinGecko lists (checked on the
 *   server), swapped from the person's own wallet.
 * - Buy on a regulated exchange: opens a sheet of exchanges licensed in the
 *   person's country (Hata, Luno and the rest in Malaysia).
 * Every button leaves Splashz: Splashz doesn't sell crypto and takes no fee.
 */
export function BuyOptions({
  symbol,
  stock,
  jupiterUrl: url,
  onRegulated,
  onTrade,
}: {
  symbol: string;
  stock: boolean;
  jupiterUrl: string | null;
  onRegulated: () => void;
  /** Buy or sell inside Splashz (16 Dec 2026). */
  onTrade: (side: "buy" | "sell") => void;
}) {
  // Only ever link to jup.ag's swap page (the server builds it from a checked mint).
  const jupiterUrl = url && url.startsWith(`${JUPITER_SWAP_URL}?`) ? url : null;
  if (stock && !jupiterUrl) {
    return (
      <GlassCard data-rise className="flex items-start gap-3 p-4">
        <Eye size={22} className="mt-0.5 shrink-0 text-sub" />
        <p className="text-[14px] text-sub">Watch only. CoinGecko lists no Solana token for this stock, so there&apos;s no buy button.</p>
      </GlassCard>
    );
  }

  return (
    <GlassCard data-rise className="flex flex-col gap-3 p-5" aria-labelledby="buy-heading">
      <h2 id="buy-heading" className="text-[17px] font-bold tracking-tight">
        {symbol}
      </h2>

      {/* Buy and sell side by side, because a holder's two questions are the
          same size. Both open the same sheet, which says honestly whether
          Splashz can do it yet rather than showing a form that cannot submit. */}
      {stock ? null : (
        <div className="flex flex-col gap-1.5">
          <div className="flex gap-2">
            <PillButton size="lg" className="flex-1" onClick={() => onTrade("buy")}>
              Buy
            </PillButton>
            <PillButton size="lg" variant="secondary" className="flex-1" onClick={() => onTrade("sell")}>
              Sell
            </PillButton>
          </div>
          <p className="px-1 text-[13px] text-sub">From your own wallet. Splashz never holds your money.</p>
        </div>
      )}

      {stock ? null : (
        <div className="flex flex-col gap-1.5">
          <PillButton size="lg" variant="secondary" className="w-full" onClick={onRegulated}>
            <Bank size={20} aria-hidden="true" />
            Buy on a regulated exchange
          </PillButton>
          <p className="px-1 text-[13px] text-sub">With your local money, on an exchange licensed where you live.</p>
        </div>
      )}

      {jupiterUrl ? (
        <div className="flex flex-col gap-1.5">
          <a href={jupiterUrl} target="_blank" rel="noopener noreferrer" className={cn(PILL, stock ? "btn-primary" : "btn-secondary")}>
            Swap in your wallet
            <ArrowSquareOut size={18} aria-hidden="true" />
            <span className="sr-only">(opens a swap in a new tab)</span>
          </a>
          <p className="px-1 text-[13px] text-sub">
            {symbol === "USDC" ? "Swap SOL for USDC" : `Swap USDC for ${symbol}`}, from your own wallet.
            {stock ? " Where stocks can be traded is decided by the venue, not by Splashz. Not available in every country." : ""}
          </p>
        </div>
      ) : null}

      <p className="text-[12px] text-sub">
        Splashz doesn&apos;t sell crypto and takes no fee; the venue sets its own.
      </p>
    </GlassCard>
  );
}
