"use client";

import { useState } from "react";
import { ArrowSquareOut } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { SoonChip } from "@/components/grow/bits";
import { DAY_MS, formatCandleTime } from "@/lib/candles";
import { linkHost } from "@/lib/coin-profile";
import { formatCompact, formatPct, formatPrice, formatSupply, trendOf, zoneFor, type CoinDetailResponse, type CoinProfile, type Vs } from "@/lib/market";
import { cn } from "@/lib/cn";

// The coin's profile under the chart: key stats, CoinGecko's description as
// plain text, categories and links, and the Shariah screening card. Every
// number is CoinGecko's, in the unit shown. Display only.

/** Long enough to need "Read more" at about five lines on a phone. */
const LONG_DESCRIPTION = 280;

function Stat({ label, value, lines = [] }: { label: string; value: string; lines?: Array<{ text: string; tone?: string }> }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-sub">{label}</dt>
      <dd className="tabular truncate text-[16px] font-semibold">{value}</dd>
      {lines.map((l) => (
        <dd key={l.text} className={cn("tabular truncate text-[12px] font-semibold", l.tone ?? "text-sub")}>
          {l.text}
        </dd>
      ))}
    </div>
  );
}

/** Date, then "−66.1% from it", each on its own line. */
function extremeLines(date: string | null, pct: number | null): Array<{ text: string; tone?: string }> {
  const out: Array<{ text: string; tone?: string }> = [];
  if (date) out.push({ text: date });
  if (pct !== null) out.push({ text: `${formatPct(pct)} from it`, tone: toneOf(pct) });
  return out;
}

function dateIn(iso: string | null, vs: Vs): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : formatCandleTime(ms, DAY_MS, zoneFor(vs).offsetSec);
}

const toneOf = (pct: number | null) => {
  const t = trendOf(pct);
  return t === "up" ? "text-green" : t === "down" ? "text-red" : "text-sub";
};

/** Key stats: rank, size, 24h range, supply, all-time high and low. */
export function KeyStats({ d }: { d: CoinDetailResponse }) {
  const vs = d.vs;
  const s = d.profile?.stats ?? null;
  const sym = d.symbol;
  const supply = (n: number | null, infinite = false) => {
    const v = formatSupply(n, infinite);
    return v === "–" || v === "∞" ? v : `${v} ${sym}`;
  };
  const athDate = dateIn(s?.athDate ?? null, vs);
  const atlDate = dateIn(s?.atlDate ?? null, vs);
  return (
    <GlassCard data-rise className="flex flex-col gap-3 p-5" aria-labelledby="stats-heading">
      <h2 id="stats-heading" className="text-[17px] font-bold tracking-tight">
        Key stats
      </h2>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Stat label="Rank" value={d.rank ? `#${d.rank}` : "–"} />
        <Stat label="Market cap" value={formatCompact(d.marketCap, vs)} />
        <Stat label="Fully diluted" value={formatCompact(d.fdv, vs)} />
        <Stat label="Volume 24h" value={formatCompact(d.volume24h, vs)} />
        {s ? (
          <>
            <Stat label="24h high" value={formatPrice(s.high24h, vs)} />
            <Stat label="24h low" value={formatPrice(s.low24h, vs)} />
            <Stat label="Circulating" value={supply(s.circulating)} />
            <Stat label="Total supply" value={supply(s.total)} />
            <Stat label="Max supply" value={supply(s.max, s.maxInfinite)} />
            <span aria-hidden="true" />
            <Stat label="All-time high" value={formatPrice(s.ath, vs)} lines={extremeLines(athDate, s.athChangePct)} />
            <Stat label="All-time low" value={formatPrice(s.atl, vs)} lines={extremeLines(atlDate, s.atlChangePct)} />
          </>
        ) : null}
      </dl>
      {s ? null : <p className="text-[13px] text-sub">More stats couldn&apos;t load from CoinGecko right now.</p>}
    </GlassCard>
  );
}

/** CoinGecko's description (plain text), categories, genesis date and hashing algorithm. */
export function About({ name, profile }: { name: string; profile: CoinProfile | null }) {
  const [open, setOpen] = useState(false);
  const text = profile?.description ?? null;
  const long = text !== null && (text.length > LONG_DESCRIPTION || text.split("\n").length > 5);
  const facts: Array<[string, string]> = [];
  if (profile?.genesisDate) facts.push(["Genesis date", formatCandleTime(Date.parse(`${profile.genesisDate}T00:00:00Z`), DAY_MS, 0)]);
  if (profile?.hashingAlgorithm) facts.push(["Hashing algorithm", profile.hashingAlgorithm]);

  return (
    <GlassCard data-rise className="flex flex-col gap-3 p-5" aria-labelledby="about-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="about-heading" className="text-[17px] font-bold tracking-tight">
          About {name}
        </h2>
        <span className="shrink-0 text-[12px] text-faint">From CoinGecko</span>
      </div>

      {profile === null ? (
        <p className="text-[14px] text-sub">CoinGecko&apos;s description couldn&apos;t load right now.</p>
      ) : text === null ? (
        <p className="text-[14px] text-sub">CoinGecko has no description for this coin.</p>
      ) : (
        <div className="flex flex-col items-start gap-1">
          <p id="about-text" className={cn("whitespace-pre-line text-[14px] leading-relaxed", !open && long && "line-clamp-5")}>
            {text}
          </p>
          {long ? (
            <button
              type="button"
              aria-expanded={open}
              aria-controls="about-text"
              onClick={() => setOpen((o) => !o)}
              className="press -ml-2 min-h-11 min-w-11 rounded-full px-2 text-[14px] font-semibold text-teal"
            >
              {open ? "Show less" : "Read more"}
            </button>
          ) : null}
        </div>
      )}

      {profile && profile.categories.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Categories">
          {profile.categories.map((c) => (
            <li key={c} className="rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ background: "var(--chip-neutral-bg)" }}>
              {c}
            </li>
          ))}
        </ul>
      ) : null}

      {facts.length > 0 ? (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          {facts.map(([k, v]) => (
            <Stat key={k} label={k} value={v} />
          ))}
        </dl>
      ) : null}
    </GlassCard>
  );
}

/** Homepage, whitepaper and explorer: plain text links out, http(s) only (checked on the server). */
export function CoinLinks({ profile }: { profile: CoinProfile | null }) {
  const all: Array<[string, string | null]> = profile
    ? [
        ["Website", profile.links.homepage],
        ["Whitepaper", profile.links.whitepaper],
        ["Explorer", profile.links.explorer],
      ]
    : [];
  const links = all.filter((l): l is [string, string] => typeof l[1] === "string" && /^https?:\/\//.test(l[1]));
  if (links.length === 0) return null;
  return (
    <GlassCard data-rise className="flex flex-col gap-1 p-3" aria-labelledby="links-heading">
      <h2 id="links-heading" className="px-2 pt-1 text-[17px] font-bold tracking-tight">
        Links
      </h2>
      <ul className="flex flex-col">
        {links.map(([label, href]) => (
          <li key={label}>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="press flex min-h-12 items-center gap-3 rounded-2xl px-2 hover:bg-[var(--chip-neutral-bg)]"
            >
              <span className="text-[15px] font-semibold">{label}</span>
              <span className="min-w-0 flex-1 truncate text-right text-[13px] text-sub">{linkHost(href)}</span>
              <ArrowSquareOut size={18} aria-hidden="true" className="shrink-0 text-sub" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </GlassCard>
  );
}

/**
 * Shariah screening. Splash rates no coins: this says so and shows "Coming
 * soon" until a recognised Shariah adviser's screening is connected. It
 * never labels a coin either way.
 */
export function ShariahCard({ shariah }: { shariah: CoinDetailResponse["shariah"] }) {
  return (
    <GlassCard data-rise className="flex flex-col gap-2 p-5" aria-labelledby="shariah-heading">
      <div className="flex items-center justify-between gap-3">
        <h2 id="shariah-heading" className="text-[17px] font-bold tracking-tight">
          Shariah screening
        </h2>
        {shariah.status === "coming-soon" ? <SoonChip /> : null}
      </div>
      <p className="text-[14px] text-sub">
        Splash doesn&apos;t rate coins for Shariah yet. We&apos;ll show a screening from a recognised Shariah adviser once we have one.
      </p>
    </GlassCard>
  );
}
