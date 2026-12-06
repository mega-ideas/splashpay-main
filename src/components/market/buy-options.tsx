"use client";

import { useParams } from "next/navigation";
import { ArrowSquareOut, Bank, Eye, ListBullets } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { PillButton } from "@/components/glass/pill-button";
import { LISTINGS_CHECKED, availabilityText, listedOn } from "@/lib/coin-listings";
import { EXCHANGES, HATA, JUPITER_SWAP_URL, coinIdSchema, hataUrl } from "@/lib/market";
import { cn } from "@/lib/cn";

// NEXT_PUBLIC_ values are inlined at build time, so read it by its full name.
const HATA_LINK = hataUrl(process.env.NEXT_PUBLIC_HATA_SIGNUP_URL);
/** Luno Malaysia, from the SC-registered exchange list. */
const LUNO = EXCHANGES.find((x) => x.name === "Luno Malaysia")!;

/** The coin id from the /market/[coin] address, when the caller doesn't pass one. */
function useCoinId(id: string | undefined): string | null {
  const params = useParams<{ coin?: string | string[] }>();
  if (id) return id;
  const raw = Array.isArray(params?.coin) ? params.coin[0] : params?.coin;
  if (!raw) return null;
  try {
    const decoded = decodeURIComponent(raw);
    return coinIdSchema.safeParse(decoded).success ? decoded : null;
  } catch {
    return null;
  }
}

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
 * mint CoinGecko lists (checked on the server); Hata and Luno for ringgit, each
 * only when it lists the coin (coin-listings); and the full list of
 * SC-registered exchanges behind "More exchanges". Every button leaves
 * Splash: Splash doesn't sell crypto and takes no fee. Text only, no logos.
 */
export function BuyOptions({
  id,
  symbol,
  stock,
  jupiterUrl: url,
  onMoreExchanges,
}: {
  /** CoinGecko id; read from the address when not given. */
  id?: string;
  symbol: string;
  stock: boolean;
  jupiterUrl: string | null;
  onMoreExchanges: () => void;
}) {
  const coinId = useCoinId(id);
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

      {stock ? null : coinId === null ? (
        // No coin id to look up: the old generic Hata link, with the old caveat.
        <div className="flex flex-col gap-1.5">
          <ExternalPill href={HATA_LINK} variant={jupiterUrl ? "secondary" : "primary"} label="opens Hata's site in a new tab">
            <Bank size={20} aria-hidden="true" />
            Buy with ringgit on {HATA.name}
          </ExternalPill>
          <p className="px-1 text-[13px] text-sub">
            Registered with the Securities Commission Malaysia. Check that {HATA.name} lists {symbol}.
          </p>
        </div>
      ) : (
        <RinggitOptions id={coinId} symbol={symbol} jupiter={Boolean(jupiterUrl)} />
      )}

      {stock ? null : (
        <PillButton variant="secondary" className="w-full" onClick={onMoreExchanges}>
          <ListBullets size={18} aria-hidden="true" />
          More exchanges
        </PillButton>
      )}

      <p className="text-[12px] text-faint">
        You&apos;ll leave Splashz. Splashz doesn&apos;t sell crypto and takes no fee; {stock ? "Jupiter sets its" : jupiterUrl ? "Jupiter and the exchanges set their" : "the exchange sets its"} own fees.
      </p>
    </GlassCard>
  );
}

/** Hata and Luno buttons, each only when that exchange lists the coin. */
function RinggitOptions({ id, symbol, jupiter }: { id: string; symbol: string; jupiter: boolean }) {
  const on = listedOn(id);
  const hata = on.includes("hata");
  const luno = on.includes("luno");
  return (
    <div className="flex flex-col gap-1.5">
      <p className="px-1 text-[14px] font-semibold">{availabilityText(id)}</p>
      {hata ? (
        <ExternalPill href={HATA_LINK} variant={jupiter ? "secondary" : "primary"} label="opens Hata's site in a new tab">
          <Bank size={20} aria-hidden="true" />
          Buy with ringgit on {HATA.name}
        </ExternalPill>
      ) : null}
      {luno ? (
        <ExternalPill href={LUNO.url} variant={jupiter || hata ? "secondary" : "primary"} label="opens Luno's site in a new tab">
          <Bank size={20} aria-hidden="true" />
          Buy with ringgit on Luno
        </ExternalPill>
      ) : null}
      <p className="px-1 text-[13px] text-sub">
        {hata || luno
          ? `Registered with the Securities Commission Malaysia. ${symbol} listed as of ${LISTINGS_CHECKED}.`
          : `Neither lists ${symbol} as of ${LISTINGS_CHECKED}. Other exchanges registered with the Securities Commission Malaysia might.`}
      </p>
    </div>
  );
}
