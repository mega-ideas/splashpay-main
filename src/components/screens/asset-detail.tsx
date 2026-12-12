"use client";

import Link from "next/link";
import { ArrowDown, Bank, Coffee, PaperPlaneTilt, Plant, QrCode, Scan, ShieldCheck, Warning, WarningCircle } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { Amount } from "@/components/glass/amount";
import { PillButton } from "@/components/glass/pill-button";
import { TokenBadge } from "@/components/screens/assets";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useBalances, useJson, usePrices } from "@/lib/client/hooks";
import { cachedProofHeaders } from "@/lib/client/wallet-proof";
import { formatRinggit, formatUnits } from "@/lib/money";
import { PEG_BAND_BPS, pegLine, pegVerdict, type PegCheck } from "@/lib/peg";
import { publicConfig, solscanTx } from "@/lib/config";
import { tokenByMint, tokensFor, type TokenSymbol } from "@/lib/solana/tokens";
import { depositTitle, type ActivityItem } from "@/lib/activity";
import { sendHref } from "@/lib/send-link";
import { isTransferId, receiptPath } from "@/lib/transfers/receipt";
import { cn } from "@/lib/cn";

const KIND: Record<TokenSymbol, string> = {
  USDC: "US dollar stablecoin",
  USDT: "US dollar stablecoin",
  MYRC: "Ringgit stablecoin",
};

const ABOUT: Record<TokenSymbol, string> = {
  USDC: "A US dollar stablecoin: 1 USDC aims to be worth US$1. It isn't a bank deposit.",
  USDT: "A US dollar stablecoin: 1 USDT aims to be worth US$1. It isn't a bank deposit.",
  MYRC: "A ringgit stablecoin: 1 MYRC aims to be worth RM 1. It isn't a bank deposit.",
};

const time = (iso: string) =>
  new Date(iso).toLocaleString("en-MY", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Signed peg deviation over 7 days, with the ±1% band. Decorative; the verdict is in text. */
function PegChart({ series, tone }: { series: number[]; tone: "teal" | "red" }) {
  if (series.length < 2) return null;
  const W = 300;
  const H = 64;
  const span = Math.max(PEG_BAND_BPS * 1.5, ...series.map((v) => Math.abs(v)));
  const y = (bps: number) => H / 2 - (bps / span) * (H / 2 - 4);
  const pts = series.map((v, i) => `${((i / (series.length - 1)) * W).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={cn("mt-3 h-16 w-full", tone === "teal" ? "text-teal" : "text-red")} aria-hidden="true" preserveAspectRatio="none">
      <rect x="0" y={y(PEG_BAND_BPS)} width={W} height={y(-PEG_BAND_BPS) - y(PEG_BAND_BPS)} fill="var(--chip-neutral-bg)" />
      <line x1="0" x2={W} y1={H / 2} y2={H / 2} stroke="var(--line)" strokeWidth="1" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function PegCard({ symbol }: { symbol: TokenSymbol }) {
  const { data, error, loading } = useJson<PegCheck>(`/api/peg?symbol=${symbol}`, { refreshMs: 60_000 });
  const ok = data?.status === "held";
  const off = data?.status === "off-peg";
  return (
    <GlassCard data-rise className="p-4">
      <div className="flex items-center gap-3">
        <Orb tone={ok ? "teal" : off ? "red" : "ink"} size="md">
          {off ? <Warning size={20} weight="fill" /> : <ShieldCheck size={20} weight="fill" />}
        </Orb>
        <h2 id="peg-title" className="flex-1 text-[16px] font-semibold">
          Peg check
        </h2>
      </div>
      {loading ? (
        <div className="mt-3 h-20 animate-pulse rounded-2xl" style={{ background: "var(--chip-neutral-bg)" }} />
      ) : error || !data ? (
        <p className="mt-3 text-[14px] text-sub">Couldn&apos;t load the peg check from CoinGecko right now. {error}</p>
      ) : (
        <>
          {data.price ? <p className="tabular mt-3 text-[22px] font-semibold tracking-tight">{pegLine(data.symbol, data.peg, BigInt(data.price))}</p> : null}
          <p className={cn("mt-1 text-[14px] font-semibold", ok ? "text-teal" : off ? "text-red" : "text-sub")}>{pegVerdict(data)}</p>
          {data.status !== "unavailable" ? <PegChart series={data.series} tone={ok ? "teal" : "red"} /> : null}
          <p className="mt-2 text-[12px] text-sub">
            Price data by CoinGecko
            {data.asOf ? ` · ${time(data.asOf)}` : ""}
            {data.stale ? " · last good price" : ""}
          </p>
        </>
      )}
    </GlassCard>
  );
}

export interface Row {
  key: string;
  title: string;
  sub: string;
  amount: string;
  incoming: boolean;
  chip: string;
  tone: OrbTone;
  Icon: typeof Coffee;
  href: string | null;
  external: boolean;
  /** A second target on the row: the amount opens it (a café order's receipt). */
  receipt?: string;
}

/**
 * The activity items that moved this token, as display rows. Pass "all" for
 * every token at once - that is the only difference between an asset page's
 * list and the full history.
 */
export function rowsFor(items: ActivityItem[], symbol: TokenSymbol | "all"): Row[] {
  const out: Row[] = [];
  for (const it of items) {
    if (it.kind === "order") {
      const paid = it.order.payMint ? tokenByMint(publicConfig.cluster, it.order.payMint)?.symbol : null;
      if (symbol !== "all" && paid !== symbol) continue;
      out.push({
        key: it.order.id,
        title: it.order.shop.name,
        sub: `${it.order.shop.isDemo ? "Demo shop by Move Labs" : "Splashz Menus"} · ${time(it.at)}`,
        amount: `−${formatRinggit(it.order.totalSen)}`,
        incoming: false,
        chip: "Paid",
        tone: "gold",
        Icon: Coffee,
        // The row opens the shop's page, to order again; the amount opens the receipt.
        href: `/shops/${it.order.shop.slug}`,
        external: false,
        receipt: `/receipt/${it.order.id}`,
      });
      continue;
    }
    if (symbol !== "all" && it.symbol !== symbol) continue;
    const amt = formatUnits(BigInt(it.amountBase), it.decimals, 2);
    if (it.kind === "deposit") {
      const checking = it.state === "checking" || it.state === "still-checking";
      out.push({
        key: it.id,
        title: depositTitle(it),
        sub: `Added · ${time(it.at)}`,
        amount: `+${amt}`,
        incoming: true,
        chip: it.state === "rejected" ? "Not accepted" : checking ? "Checking" : "Received",
        tone: it.state === "rejected" ? "red" : checking ? "gold" : "green",
        Icon: ArrowDown,
        href: "/add",
        external: false,
      });
      continue;
    }
    const incoming = it.kind === "received";
    // Sends and receives open the lasting receipt; cash-outs still go to Solscan.
    const receipt = it.kind !== "cashout" && isTransferId(it.id);
    out.push({
      key: it.id,
      title: it.kind === "received" ? `From ${it.who}` : it.who,
      sub: `${it.kind === "cashout" ? "Cash out" : incoming ? "Splashz user" : "Sent"} · ${time(it.at)}`,
      amount: `${incoming ? "+" : "−"}${amt}`,
      incoming,
      chip: it.kind === "cashout" ? "Cashed out" : incoming ? "Received" : "Sent",
      tone: it.kind === "cashout" ? "violet" : incoming ? "green" : "blue",
      Icon: it.kind === "cashout" ? Bank : PaperPlaneTilt,
      href: receipt ? receiptPath(it.id) : it.txSig ? solscanTx(it.txSig) : null,
      external: !receipt,
    });
  }
  return out;
}

/**
 * The rows themselves: one list, two callers (an asset's page and the full
 * history). A cafe-order row has two targets and is easy to get subtly wrong,
 * so it lives here once instead of being copied.
 *
 * `label` is the list's accessible name and `empty` the line shown in place
 * of it - both passed in, because "No all activity yet" is not a sentence.
 */
export function ActivityRows({ rows, label, empty, loading, error }: { rows: Row[]; label: string; empty: string; loading: boolean; error?: string | null }) {
  return (
    <GlassCard rise={false} className="px-4 py-1">
      {error && loading ? (
        <p className="py-4 text-[14px] text-sub">Couldn&apos;t load activity. {error}</p>
      ) : loading ? (
        <div className="my-3 h-12 animate-pulse rounded-2xl" style={{ background: "var(--chip-neutral-bg)" }} />
      ) : rows.length === 0 ? (
        <p className="py-4 text-[14px] text-sub">{empty}</p>
      ) : (
        <ul aria-label={label}>
          {rows.map((r, i) => {
            const body = (
              <>
                <Orb tone={r.tone} size="md">
                  <r.Icon size={20} weight="fill" />
                </Orb>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold">{r.title}</span>
                  <span className="block text-[13px] text-sub">{r.sub}</span>
                </span>
                <span className="flex flex-col items-end gap-0.5">
                  <span className={cn("tabular text-[16px] font-semibold", r.incoming && "text-green")}>{r.amount}</span>
                  <span className="text-[12px] text-sub">{r.chip}</span>
                </span>
              </>
            );
            const cls = "flex min-h-16 items-center gap-3 py-2.5";
            if (r.receipt && r.href) {
              // Two targets: the shop (order again) and the receipt (the amount).
              return (
                <li key={r.key} className={cn("flex items-center gap-3", i > 0 && "border-t border-line")}>
                  <Link href={r.href} aria-label={`Order again at ${r.title}`} className={cn(cls, "press min-w-0 flex-1")}>
                    <Orb tone={r.tone} size="md">
                      <r.Icon size={20} weight="fill" />
                    </Orb>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-semibold">{r.title}</span>
                      <span className="block truncate text-[13px] text-sub">{r.sub}</span>
                    </span>
                  </Link>
                  <Link href={r.receipt} aria-label={`Receipt, ${r.amount.replace("−", "")}`} className="press flex min-h-11 flex-col items-end justify-center gap-0.5">
                    <span className="tabular text-[16px] font-semibold">{r.amount}</span>
                    <span className="text-[12px] text-sub">{r.chip} · Receipt</span>
                  </Link>
                </li>
              );
            }
            return (
              <li key={r.key} className={cn(i > 0 && "border-t border-line")}>
                {r.href ? (
                  r.external ? (
                    <a href={r.href} target="_blank" rel="noreferrer" className={cn(cls, "press")}>
                      {body}
                    </a>
                  ) : (
                    <Link href={r.href} className={cn(cls, "press")}>
                      {body}
                    </Link>
                  )
                ) : (
                  <div className={cls}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </GlassCard>
  );
}

function ActivityList({ address, symbol }: { address: string; symbol: TokenSymbol }) {
  const { data, error } = useJson<{ items: ActivityItem[] }>(`/api/activity?owner=${address}`, { refreshMs: 30_000, headers: cachedProofHeaders(address) });
  const rows = data ? rowsFor(data.items, symbol) : [];
  return (
    <section data-rise className="flex flex-col gap-2" aria-labelledby="activity-title">
      <h2 id="activity-title" className="px-1 text-[15px] font-semibold text-sub">
        Activity
      </h2>
      <ActivityRows rows={rows} label={`${symbol} activity`} empty={`No ${symbol} activity yet.`} loading={!data} error={error} />
    </section>
  );
}

const ACTIONS: Array<{ href: (s: TokenSymbol) => string; label: string; tone: OrbTone; Icon: typeof Scan; only?: TokenSymbol[] }> = [
  { href: () => "/scan", label: "Pay", tone: "gold", Icon: Scan },
  { href: (s) => sendHref({ token: s }), label: "Send", tone: "blue", Icon: PaperPlaneTilt },
  { href: () => "/receive", label: "Receive", tone: "green", Icon: QrCode },
  { href: () => "/grow/explore", label: "Earn", tone: "teal", Icon: Plant, only: ["USDC", "MYRC"] },
];

export function AssetDetailScreen({ symbol }: { symbol: TokenSymbol }) {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const balances = useBalances(address);
  const prices = usePrices();
  const onNetwork = tokensFor(publicConfig.cluster).some((t) => t.symbol === symbol);
  const row = balances.data?.tokens.find((t) => t.symbol === symbol) ?? null;
  // Token amount to 2 places as "cents" for the big figure (rounded down).
  const cents = row ? BigInt(row.base) / 10n ** BigInt(Math.max(0, row.decimals - 2)) : null;

  return (
    <>
      <GlassCard data-rise strong className="p-5">
        <div className="flex items-center gap-3">
          <TokenBadge symbol={symbol} image={prices.data?.images[symbol]} size="lg" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] text-sub">
              {KIND[symbol]} · {symbol}
            </span>
            <span className="block text-[13px] text-sub">On Solana</span>
          </span>
        </div>
        <div className="mt-4 min-h-[52px]">
          {!address ? (
            <p className="text-[15px] text-sub">
              {wallet.configured ? "Sign in to see your balance." : "Sign-in isn't available right now. Try again in a few minutes."}
            </p>
          ) : !onNetwork ? (
            <p className="text-[15px] text-sub">{symbol} isn&apos;t on {publicConfig.cluster} in this app. Judge mode uses devnet USDC.</p>
          ) : balances.error && !balances.data ? (
            <p className="text-[15px] text-red">Couldn&apos;t load your balance. {balances.error}</p>
          ) : cents === null ? (
            <div className="h-[44px] w-44 animate-pulse rounded-2xl" style={{ background: "var(--chip-neutral-bg)" }} />
          ) : (
            <p className="flex items-baseline gap-2">
              <Amount sen={cents} currency={null} className="text-[42px]" />
              <span className="text-[17px] font-semibold text-sub">{symbol}</span>
            </p>
          )}
        </div>
        {address && row ? (
          <p className="mt-1 text-[13px] text-sub">
            {row.sen !== null ? `≈ ${formatRinggit(BigInt(row.sen))}` : "No RM price right now"} · wallet ··{address.slice(-4)}
          </p>
        ) : null}
        <nav aria-label={`${symbol} actions`} className="mt-4 grid grid-cols-4 gap-2">
          {ACTIONS.filter((a) => !a.only || a.only.includes(symbol)).map(({ href, label, tone, Icon }) => (
            <Link key={label} href={href(symbol)} className="press flex flex-col items-center gap-1.5 py-1">
              <Orb tone={tone} size="md">
                <Icon size={20} weight="bold" />
              </Orb>
              <span className="text-[13px] font-semibold">{label}</span>
            </Link>
          ))}
        </nav>
      </GlassCard>

      <p data-rise className="flex items-start gap-2 px-1 text-[13px] text-sub">
        <WarningCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
        {ABOUT[symbol]}
      </p>

      <PegCard symbol={symbol} />

      {address ? (
        <ActivityList address={address} symbol={symbol} />
      ) : wallet.configured ? (
        <PillButton data-rise onClick={wallet.login}>
          Sign in
        </PillButton>
      ) : null}
    </>
  );
}
