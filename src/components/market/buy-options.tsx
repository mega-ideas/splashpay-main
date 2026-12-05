"use client";

import { ArrowSquareOut, Bank, Eye, ListBullets } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { PillButton } from "@/components/glass/pill-button";
import { HATA, JUPITER_SWAP_URL, hataUrl } from "@/lib/market";
import { cn } from "@/lib/cn";

// NEXT_PUBLIC_ values are inlined at build time, so read it by its full name.
const HATA_LINK = hataUrl(process.env.NEXT_PUBLIC_HATA_SIGNUP_URL);

const PILL = "press inline-flex items-center justify-center gap-2 rounded-full font-semibold select-none min-h-14 px-6 text-[17px] w-full";

/** A PillButton-styled link that opens another site in a new tab. */
function ExternalPill({ href, variant, children, label }: { href: string; variant: "primary" | "secondary"; children: React.ReactNode; label: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cn(PILL, variant === "primary" ? "btn-primary" : "btn-secondary")}>
      {children}
      <ArrowSquareOut size={18} aria-hidden="true" />
      <span className="sr-only">({label})</span>
    </a>
  );
}

/**
 * Where to buy a coin, on the coin page. Jupiter for anything with a Solana
 * mint CoinGecko lists (checked on the server), Hata for ringgit, and the full
 * list of SC-registered exchanges behind "More exchanges". Every button leaves
 * Splash: Splash doesn't sell crypto and takes no fee. Text only, no logos.
 */
export function BuyOptions({
  symbol,
  stock,
  jupiterUrl: url,
  onMoreExchanges,
}: {
  symbol: string;
  stock: boolean;
  jupiterUrl: string | null;
  onMoreExchanges: () => void;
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
        Buy {symbol}
      </h2>

      {jupiterUrl ? (
        <div className="flex flex-col gap-1.5">
          <ExternalPill href={jupiterUrl} variant="primary" label="opens jup.ag in a new tab">
            Buy on Jupiter
          </ExternalPill>
          <p className="px-1 text-[13px] text-sub">
            {symbol === "USDC" ? "Swap SOL for USDC" : `Swap USDC for ${symbol}`} on Jupiter, from your own wallet.
            {stock ? " Jupiter decides where stocks are available. Not available in every country." : ""}
          </p>
        </div>
      ) : null}

      {stock ? null : (
        <div className="flex flex-col gap-1.5">
          <ExternalPill href={HATA_LINK} variant={jupiterUrl ? "secondary" : "primary"} label="opens Hata's site in a new tab">
            <Bank size={20} aria-hidden="true" />
            Buy with ringgit on {HATA.name}
          </ExternalPill>
          <p className="px-1 text-[13px] text-sub">
            Registered with the Securities Commission Malaysia. Check that {HATA.name} lists {symbol}.
          </p>
        </div>
      )}

      {stock ? null : (
        <PillButton variant="secondary" className="w-full" onClick={onMoreExchanges}>
          <ListBullets size={18} aria-hidden="true" />
          More exchanges
        </PillButton>
      )}

      <p className="text-[12px] text-faint">
        You&apos;ll leave Splash. Splash doesn&apos;t sell crypto and takes no fee; {stock ? "Jupiter sets its" : jupiterUrl ? "Jupiter and the exchanges set their" : "the exchange sets its"} own fees.
      </p>
    </GlassCard>
  );
}
