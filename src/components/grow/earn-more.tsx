"use client";

import Link from "next/link";
import { ArrowUpRight, CaretRight, Info } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Sheet } from "@/components/glass/sheet";
import { TagChip } from "@/components/grow/bits";
import { useJson } from "@/lib/client/hooks";
import { useState } from "react";
import {
  RISK_LABEL,
  VENUE_ASSETS,
  asOfText,
  rankVenues,
  rateDisplay,
  upliftBps,
  type Venue,
  type VaultYield,
  type YieldsResponse,
} from "@/lib/yields";

/**
 * Earn more (13 Dec 2026): the same coin, priced everywhere on Solana that
 * pays a rate on it, so nobody has to leave Splashz to find out they could be
 * earning more.
 *
 * Two rules decide what this screen may say, and they are the whole design:
 *
 *  1. A row either moves money or it does not. Splashz has a signed flow for
 *     Jupiter Lend USDC and JupSOL, so those rows say "Move here" and open
 *     the screen that does it. Every other row is a link out to the
 *     protocol's own site, labelled as one. There is no "Coming soon" and
 *     nothing that looks like a button but is not.
 *  2. Nothing is comparable unless it is like-for-like. See the note on
 *     VENUES in src/lib/yields.ts for what was left out and why - curated RWA
 *     vaults and liquidity pools are different products, not better prices.
 *
 * The rates are DeFiLlama's, display only, never used in a transaction.
 */


type Row = Venue & VaultYield;

function Rate({ row }: { row: Row }) {
  const r = rateDisplay(row.apy30dBps, row.apyBps);
  const none = row.apy30dBps === null && row.apyBps === null;
  return (
    <span className="shrink-0 text-right">
      <span className={cnBig(none)}>{r.big}</span>
      <span className="block text-[11px] text-sub">{none ? "no rate from DeFiLlama" : r.small}</span>
    </span>
  );
}

function cnBig(none: boolean) {
  return none ? "tabular block text-[14px] font-semibold text-sub" : "tabular block text-[17px] font-bold";
}

/** The inside of a row: identical whether the row is a Link or an anchor. */
function RowBody({ row, best }: { row: Row; best: boolean }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[15.5px] font-bold">{row.protocol}</span>
          {row.move ? <TagChip tone="green">In Splashz</TagChip> : null}
          {best && !row.move ? <TagChip>Best today</TagChip> : null}
        </span>
        <span className="mt-0.5 block text-[12.5px] text-sub">
          {row.market} · {row.kind.toLowerCase()} · {RISK_LABEL[row.risk].toLowerCase()}
        </span>
      </span>
      <Rate row={row} />
      {row.move ? (
        <CaretRight size={18} weight="bold" className="shrink-0 text-sub" aria-hidden="true" />
      ) : (
        <ArrowUpRight size={18} weight="bold" className="shrink-0 text-sub" aria-hidden="true" />
      )}
    </>
  );
}

function AssetGroup({ asset, rates, loading }: { asset: Venue["asset"]; rates: Record<string, VaultYield> | undefined; loading: boolean }) {
  const ranked = rankVenues(asset, (pool) => rates?.[pool] ?? { apyBps: null, apy30dBps: null, tvlUsd: null, asOf: null });
  const gap = upliftBps(ranked);
  const bestId = ranked[0]?.id;
  const ours = ranked.find((r) => r.move !== null);
  const bestName = ranked[0]?.protocol;

  return (
    <section aria-labelledby={`earn-more-${asset}`} className="flex flex-col gap-2">
      <div className="flex items-end justify-between gap-3 px-1">
        <h3 id={`earn-more-${asset}`} className="text-[16px] font-bold">
          Your {asset}
        </h3>
        <p className="text-[12px] text-sub">{ranked.length} places</p>
      </div>

      {/* The comparison in one sentence, and only when there is a real gap to
          report. "today" is load-bearing: the rate can close or widen
          tomorrow, so this is never phrased as money the user would get. */}
      {!loading && gap !== null && ours && bestName ? (
        <p className="px-1 text-[13px] text-sub">
          Today {bestName} ({ranked[0]!.market}) pays about {(gap / 100).toFixed(2)}% a year more than {ours.protocol} ({ours.market}). Variable, and it
          can change tomorrow.
        </p>
      ) : null}

      <GlassCard rise={false} strong className="px-4">
        {ranked.map((row, i) => {
          const body = <RowBody row={row} best={row.id === bestId} />;
          return (
            <div key={row.id} className={i > 0 ? "border-t border-line" : undefined}>
              {row.move ? (
                <Link href={row.move} className="press flex min-h-[64px] items-center gap-3 py-3">
                  {body}
                </Link>
              ) : (
                <a
                  href={row.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="press flex min-h-[64px] items-center gap-3 py-3"
                  // Said out loud, because tapping this leaves Splashz for a
                  // site we do not run and cannot vouch for.
                  aria-label={`${row.protocol} ${row.market}, opens ${new URL(row.url).host} in a new tab`}
                >
                  {body}
                </a>
              )}
            </div>
          );
        })}
      </GlassCard>
    </section>
  );
}

export function EarnMore() {
  const res = useJson<YieldsResponse>("/api/yields");
  const [why, setWhy] = useState(false);
  const asOf = asOfText(res.data?.asOf);

  return (
    <>
      <section data-rise aria-labelledby="earn-more" className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3 px-1">
          <div className="min-w-0">
            <h2 id="earn-more" className="text-[19px] font-bold tracking-[-0.02em]">
              Could it earn more?
            </h2>
            <p className="mt-0.5 text-[13.5px] text-sub">Every place on Solana that pays a rate on the coins you hold.</p>
          </div>
          <button type="button" onClick={() => setWhy(true)} className="press -m-2 flex min-h-11 min-w-11 items-center justify-center" aria-label="Why these places">
            <Info size={20} weight="bold" className="text-sub" aria-hidden="true" />
          </button>
        </div>

        {VENUE_ASSETS.map((asset) => (
          <AssetGroup key={asset} asset={asset} rates={res.data?.rates} loading={res.loading} />
        ))}

        {/* Rates: variable, with source and date (CLAUDE.md). The second
            sentence is the honest limit of the feature - a comparison is not a
            promise that Splashz can act on it. The Shariah label and "never
            holds your money" are the screen's, stated once in its footer just
            below, rather than twice on one screen. */}
        <p className="px-1 text-[12px] text-sub">
          Rates are variable: a 30-day average with today&apos;s rate under it, from DeFiLlama{asOf}
          {res.data?.stale ? " (last good copy)" : ""}. Splashz can only move your money where a row says &ldquo;In Splashz&rdquo;; the rest open the
          protocol&apos;s own site, which Splashz doesn&apos;t run.
        </p>
      </section>

      <Sheet open={why} onClose={() => setWhy(false)} title="Why these places">
        <div className="flex flex-col gap-3 text-[14px]">
          <p>
            Every place here does one of two things with your coin: lends it to people who post crypto as collateral, or stakes it to Solana validators. That
            makes the rates comparable - the row above and the row below are the same kind of product at a different price.
          </p>
          <p>
            Rate sites also list USDC paying 7&ndash;9%. Those are curated vaults lending against real-world assets, with a manager deciding who borrows, and
            liquidity pools where most of the number is trading fees and you can end up with less of the coin than you put in. They are different products, not
            better prices, so they aren&apos;t in this list.
          </p>
          <p>
            Splashz is an interface, not a fund. It never holds your coins, it can&apos;t set any of these rates, and every move is a transaction you sign in
            your own wallet.
          </p>
        </div>
      </Sheet>
    </>
  );
}
