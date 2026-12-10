"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDown, ArrowUp, CaretRight, CheckCircle, Coins, Sparkle, Warning } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { ApproveSheet } from "@/components/pay/approve-sheet";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { Chip, TagChip } from "@/components/grow/bits";
import { CountAmount } from "@/components/grow/rate-count";
import { useJson } from "@/lib/client/hooks";
import { proofJson, useWalletProof } from "@/lib/client/wallet-proof";
import { base64ToBytes, waitForSignature } from "@/lib/client/pay";
import { formatBps } from "@/lib/earn";
import { networkFeeLabel } from "@/lib/fees";
import { formatRinggit, parseDecimal } from "@/lib/money";
import { EASE } from "@/lib/motion";
import { publicConfig, solscanTx } from "@/lib/config";
import { rateText } from "@/lib/yields";
import {
  REQUOTE_MS,
  SOL_DECIMALS,
  STAKE_LABELS,
  STAKE_RISK,
  jupsolToLamports,
  lamportsToSen,
  maxStakeLamports,
  poolRateWarning,
  sol,
  solPerJupsolText,
  type BuiltStake,
  type PoolRate,
  type StakeResponse,
} from "@/lib/stake";
import { cn } from "@/lib/cn";

// Stake SOL as JupSOL (spec 5.5a, D50). The server quotes Jupiter, builds the
// swap in the user's own wallet and simulates it (/api/stake/build); the user
// signs in their own Privy wallet. A quote older than 30 s is fetched again
// before it can be approved.

/** When a quote arrived, on this device's clock (so server clock skew can't matter). */
function arrivedAt(): number {
  return Date.now();
}

/** ", 9 Dec 2026" from an ISO time, or nothing. */
function dayText(iso: string | null | undefined): string {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? "" : `, ${new Date(t).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" })}`;
}

/** Everything a stake screen reads: rates, the pool rate, the SOL price, your SOL and JupSOL. */
export function useStake() {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const stake = useJson<StakeResponse>(publicConfig.stakeSol ? `/api/stake${address ? `?owner=${address}` : ""}` : null, { refreshMs: 60_000 });
  const d = stake.data;
  const pool: PoolRate | null = d?.pool ? { totalLamports: BigInt(d.pool.totalLamports), poolTokenSupply: BigInt(d.pool.poolTokenSupply) } : null;
  const lamports = BigInt(d?.wallet?.lamports ?? "0");
  const jupsol = BigInt(d?.wallet?.jupsolBase ?? "0");
  const solMyr = d?.solMyr ? BigInt(d.solMyr) : null;
  const jupsolLamports = pool ? jupsolToLamports(jupsol, pool) : null;
  return {
    wallet,
    address,
    stake,
    d,
    live: Boolean(d?.available),
    pool,
    lamports,
    jupsol,
    solMyr,
    /** Your JupSOL's SOL value at the stake pool rate (null if the pool couldn't be read). */
    jupsolLamports,
    /** ...and its RM value (null without the pool rate or the SOL price). */
    jupsolSen: jupsolLamports !== null && solMyr ? lamportsToSen(jupsolLamports, solMyr) : null,
  };
}

export type StakeState = ReturnType<typeof useStake>;

/** "5.14% a year · 30-day avg · variable" from DeFiLlama, or null when it has no number. */
export function stakeRateText(d: StakeResponse | null): string | null {
  if (!d) return null;
  if (d.apy.avg30dBps !== null) return `${rateText(d.apy.avg30dBps)} a year · 30-day avg · variable`;
  if (d.apy.latestBps !== null) return `${rateText(d.apy.latestBps)} a year · variable`;
  return null;
}

/** "5.14% a year, variable" for the Discover card, or null. */
export function stakeRateShort(d: StakeResponse | null): string | null {
  const bps = d?.apy.avg30dBps ?? d?.apy.latestBps ?? null;
  return bps === null ? null : `${rateText(bps)} a year, variable`;
}

/** The two labels on every stake screen. */
export function StakeLabels() {
  return (
    <div className="flex flex-wrap gap-1.5">
      <Chip tone="warn">{STAKE_LABELS.shariah}</Chip>
      <Chip tone="warn">{STAKE_LABELS.price}</Chip>
    </div>
  );
}

/** The JupSOL row in Grow's "Your vaults", when the wallet holds JupSOL. */
export function StakePositionRow({ state }: { state: StakeState }) {
  const { jupsol, jupsolLamports, jupsolSen } = state;
  return (
    <Link href="/grow/stake" className="press flex min-h-[72px] items-center gap-3 py-3">
      <Orb tone="teal" size="md">
        <Coins size={20} weight="fill" />
      </Orb>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-bold">Staked SOL</span>
        <span className="tabular block text-[13px] text-sub">
          {sol(jupsol)} JupSOL{jupsolLamports !== null ? ` · ≈ ${sol(jupsolLamports)} SOL` : ""}
        </span>
      </span>
      {jupsolSen !== null ? (
        <span className="text-right">
          <span className="tabular block text-[17px] font-bold leading-tight">{formatRinggit(jupsolSen)}</span>
          <span className="block text-[11.5px] text-sub">at today&apos;s SOL price</span>
        </span>
      ) : null}
      <CaretRight size={16} className="shrink-0 text-sub" aria-hidden="true" />
    </Link>
  );
}

type Kind = "stake" | "unstake";

export function StakeScreen() {
  const state = useStake();
  const { wallet, address, stake, d, live, pool, lamports, jupsol, solMyr, jupsolLamports, jupsolSen } = state;
  const getProof = useWalletProof();
  const rateLine = stakeRateText(d);
  const maxStake = maxStakeLamports(lamports);

  const [entry, setEntry] = useState<Kind | null>(null);
  const [value, setValue] = useState("");
  const [useAll, setUseAll] = useState(false);
  const [built, setBuilt] = useState<(BuiltStake & { receivedAt: number }) | null>(null);
  const [request, setRequest] = useState<{ kind: Kind; amountBase: string } | null>(null);
  const [sheet, setSheet] = useState(false);
  const [signed, setSigned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [requoting, setRequoting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ kind: Kind; signature: string; confirmed: boolean } | null>(null);

  let amountBase: bigint | null = null;
  let inputError: string | null = null;
  const limit = entry === "unstake" ? jupsol : maxStake;
  if (useAll) amountBase = limit;
  else if (value) {
    try {
      amountBase = parseDecimal(value, SOL_DECIMALS);
    } catch {
      inputError = "Enter an amount like 0.5 or 1.25.";
    }
  }
  if (amountBase !== null && !solMyr) inputError = "The SOL price is unavailable right now. Try again in a minute.";
  if (amountBase !== null && amountBase > limit) inputError = entry === "unstake" ? "More than the JupSOL in your wallet." : "More than you can stake. Splashz keeps 0.05 SOL back for fees.";
  // RM value of what you put in, at today's SOL price.
  const entryLamports = amountBase === null ? null : entry === "unstake" ? (pool ? jupsolToLamports(amountBase, pool) : null) : amountBase;
  const entrySen = entryLamports !== null && solMyr ? lamportsToSen(entryLamports, solMyr) : null;

  // Why the buttons are off, when it isn't just "sign in" (that has its own link above).
  const block = !publicConfig.stakeSol
    ? "Stake SOL is coming soon"
    : stake.loading
      ? null
      : !d
        ? "Stake SOL is paused: we couldn't load it. Try again in a minute."
        : !live
          ? "Stake SOL works on mainnet only"
          : null;

  function open(kind: Kind) {
    setEntry(kind);
    setUseAll(false);
    setValue("");
    setError(null);
  }

  async function fetchBuilt(req: { kind: Kind; amountBase: string }) {
    if (!address) throw new Error("Sign in first.");
    const proof = await getProof();
    const b = await proofJson<BuiltStake>("/api/stake/build", proof, { kind: req.kind, owner: address, amountBase: req.amountBase });
    setBuilt({ ...b, receivedAt: arrivedAt() });
  }

  async function review() {
    if (!entry || amountBase === null) return;
    const req = { kind: entry, amountBase: amountBase.toString() };
    setBusy(true);
    setError(null);
    try {
      await fetchBuilt(req);
      setRequest(req);
      setSigned(false);
      setEntry(null);
      setSheet(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't prepare that.");
    } finally {
      setBusy(false);
    }
  }

  // Re-quote after 30 s while the sheet is open and nothing is signed yet.
  const fetchRef = useRef(fetchBuilt);
  useEffect(() => {
    fetchRef.current = fetchBuilt;
  });
  useEffect(() => {
    if (!sheet || !built || !request || signed || busy) return;
    const wait = Math.max(0, built.receivedAt + REQUOTE_MS - arrivedAt());
    const t = window.setTimeout(() => {
      setRequoting(true);
      setError(null);
      fetchRef.current(request)
        .catch((e: unknown) => setError(e instanceof Error ? e.message : "Couldn't get a fresh quote."))
        .finally(() => setRequoting(false));
    }, wait);
    return () => window.clearTimeout(t);
  }, [sheet, built, request, signed, busy]);

  async function confirm() {
    if (!built) return;
    if (arrivedAt() - built.receivedAt > REQUOTE_MS) {
      // Too old to sign (the timed re-quote failed or hasn't run): fetch a fresh one first.
      if (!request) return;
      setRequoting(true);
      setError(null);
      fetchRef.current(request)
        .catch((e: unknown) => setError(e instanceof Error ? e.message : "Couldn't get a fresh quote."))
        .finally(() => setRequoting(false));
      return;
    }
    setBusy(true);
    setError(null);
    setStatus("Waiting for your approval…");
    let signature: string;
    try {
      // The user's own SOL pays this fee (they're staking SOL): no sponsorship.
      signature = await wallet.signAndSend(base64ToBytes(built.wire), { sponsor: false });
      setSigned(true);
    } catch (e) {
      // The wallet may fail after sending: don't promise no money moved.
      setError(e instanceof Error ? e.message : "That didn't go through.");
      setBusy(false);
      setStatus(null);
      return;
    }
    try {
      setStatus("Checking on Solana…");
      const result = await waitForSignature(signature);
      if (result === "failed") throw new Error("Solana rejected the transaction. No money moved.");
      setSheet(false);
      setDone({ kind: built.kind, signature, confirmed: result === "confirmed" });
      setValue("");
      setUseAll(false);
      stake.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't confirm it yet. Check Recent activity before trying again.");
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  const isStake = built?.kind === "stake";
  const inUnit = isStake ? "SOL" : "JupSOL";
  const outUnit = isStake ? "JupSOL" : "SOL";
  const gap = built?.poolGapBps ?? null;
  const builtLamports = built ? (isStake ? BigInt(built.inBase) : pool ? jupsolToLamports(BigInt(built.inBase), pool) : BigInt(built.outBase)) : 0n;

  return (
    <>
      <GlassCard strong className="p-5">
        <div className="flex items-center gap-3">
          <Orb tone="teal" size="md">
            <Coins size={20} weight="fill" />
          </Orb>
          <p className="flex-1 text-[17px] font-bold">Stake SOL as JupSOL</p>
          {live ? <TagChip tone="green">Live</TagChip> : d ? <TagChip tone="gold">Mainnet only</TagChip> : null}
        </div>

        {stake.loading ? (
          <div className="mt-4 h-6 w-56 animate-pulse rounded-xl motion-reduce:animate-none" style={{ background: "var(--chip-neutral-bg)" }} aria-hidden="true" />
        ) : (
          <>
            <p className="mt-3 text-[15px] font-semibold text-green">{rateLine ?? "Rate unavailable"}</p>
            <p className="text-[13px] text-sub">{rateLine ? `Staking rate from DeFiLlama${dayText(d?.apy.asOf)}` : "DeFiLlama isn't answering right now."}</p>
          </>
        )}
        <div className="mt-3">
          <StakeLabels />
        </div>

        <div className="mt-4 border-t border-line pt-4">
          {!address ? (
            <>
              <p className="text-[16px] font-bold">Sign in to see your JupSOL</p>
              <p className="mt-1 text-[14px] text-sub">Your stake is read from your own wallet. Splashz never holds your money.</p>
              {wallet.configured ? (
                <button type="button" onClick={wallet.login} className="mt-1 min-h-11 text-left text-[14px] font-semibold text-teal">
                  Sign in to stake SOL
                </button>
              ) : null}
            </>
          ) : jupsol > 0n ? (
            <>
              <p className="text-[14px] text-sub">Your staked SOL</p>
              {jupsolSen !== null ? (
                <CountAmount sen={jupsolSen} className="text-[40px] leading-tight" />
              ) : (
                <p className="amount text-[40px] leading-tight">{sol(jupsol)} JupSOL</p>
              )}
              <p className="tabular mt-1 text-[14px] font-semibold">
                {sol(jupsol)} JupSOL{jupsolLamports !== null ? ` · ≈ ${sol(jupsolLamports)} SOL at the pool rate` : ""}
              </p>
              {jupsolLamports === null ? <p className="text-[13px] text-sub">SOL value unavailable: we couldn&apos;t read the stake pool.</p> : null}
              {jupsolLamports !== null && !solMyr ? <p className="text-[13px] text-sub">RM value unavailable: no SOL price from CoinGecko.</p> : null}
            </>
          ) : (
            <>
              <p className="text-[16px] font-bold">No JupSOL yet</p>
              <p className="mt-1 text-[14px] text-sub">
                {live ? `You have ${sol(lamports)} SOL. Splashz keeps 0.05 SOL back for fees, so you can stake ${sol(maxStake)} SOL.` : "When Stake SOL is on (mainnet), JupSOL you hold shows here."}
              </p>
            </>
          )}
        </div>
      </GlassCard>

      <AnimatePresence>
        {done ? (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.32, ease: EASE.signature }}>
            <GlassCard rise={false} className="flex items-center gap-3 p-4" style={{ background: "var(--chip-green-bg)" }}>
              <Sparkle size={22} weight="fill" className="shrink-0 text-green" />
              <p className="flex-1 text-[14px]">
                <strong>{done.kind === "stake" ? "Staked your SOL" : "Unstaked to SOL"}</strong>
                {done.confirmed ? "" : " · still confirming"}
              </p>
              <a href={solscanTx(done.signature)} target="_blank" rel="noreferrer" className="text-[13px] font-semibold text-teal underline-offset-2 hover:underline">
                Solscan
              </a>
            </GlassCard>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div data-rise className="grid grid-cols-2 gap-3">
        <PillButton size="lg" disabled={!live || !address || maxStake === 0n} onClick={() => open("stake")}>
          <ArrowDown size={20} weight="bold" /> Stake SOL
        </PillButton>
        <PillButton size="lg" variant="secondary" disabled={!live || !address || jupsol === 0n} onClick={() => open("unstake")}>
          <ArrowUp size={20} weight="bold" /> Unstake
        </PillButton>
      </div>
      {block ? (
        <p data-rise className="-mt-2 px-1 text-[13px] text-sub">
          {block}
        </p>
      ) : live && address && maxStake === 0n && jupsol === 0n ? (
        <p data-rise className="-mt-2 px-1 text-[13px] text-sub">
          Add SOL to your wallet to stake. Splashz keeps 0.05 SOL back for fees.
        </p>
      ) : null}

      <GlassCard className="p-4">
        <h2 className="text-[16px] font-bold">How it works</h2>
        <ul className="mt-2 flex flex-col gap-2">
          {[
            "Your SOL is swapped for JupSOL on Jupiter, in your own wallet. Only SOL you already hold.",
            "JupSOL is backed by staked SOL, so each JupSOL is worth a little more SOL over time.",
            "Unstake swaps JupSOL back to SOL, also on Jupiter. You sign every move.",
            pool ? `Stake pool rate today: 1 JupSOL = ${solPerJupsolText(pool)} SOL` : "Stake pool rate unavailable right now",
          ].map((t) => (
            <li key={t} className="flex items-start gap-2.5 text-[14px]">
              <CheckCircle size={18} weight="bold" className="mt-0.5 shrink-0 text-teal" aria-hidden="true" />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      </GlassCard>

      <div data-rise className="flex flex-col gap-1.5 px-1">
        <p className="text-[12px] leading-relaxed text-sub">
          {STAKE_RISK} Rate: DeFiLlama 30-day average{dayText(d?.apy.asOf)}, variable. Pool rate: the JupSOL stake pool account on Solana
          {d?.pool ? `, epoch ${d.pool.epoch}` : ""}. SOL price: CoinGecko{dayText(d?.priceAsOf)}.
        </p>
        <p className="text-[12px] text-sub">Price data by CoinGecko</p>
      </div>

      <Sheet open={entry !== null} onClose={() => setEntry(null)} title={entry === "unstake" ? "Unstake JupSOL" : "Stake SOL"}>
        <p className="text-[14px] text-sub">
          {entry === "unstake" ? `You have ${sol(jupsol)} JupSOL.` : `You can stake ${sol(maxStake)} SOL. Splashz keeps 0.05 SOL back for fees.`}
        </p>
        <div className="glass mt-3 flex items-center gap-2 p-1.5 pl-4" style={{ borderRadius: 18 }}>
          <input
            value={useAll ? sol(limit, SOL_DECIMALS) : value}
            onChange={(e) => {
              setUseAll(false);
              setValue(e.target.value.replace(/[^\d.]/g, ""));
            }}
            inputMode="decimal"
            placeholder="0.00"
            aria-label={entry === "unstake" ? "JupSOL amount" : "SOL amount"}
            className="amount min-h-12 min-w-0 flex-1 bg-transparent text-[28px] outline-none"
          />
          <span className="text-[15px] font-semibold text-sub">{entry === "unstake" ? "JupSOL" : "SOL"}</span>
          <button type="button" onClick={() => setUseAll(true)} className={cn("press min-h-11 rounded-full px-4 text-[14px] font-semibold", useAll ? "btn-primary" : "btn-secondary")}>
            Max
          </button>
        </div>
        <p className={cn("mt-2 px-1 text-[13px]", inputError ? "font-semibold text-red" : "text-sub")}>
          {inputError ?? (entrySen !== null ? `About ${formatRinggit(entrySen)} at today's SOL price` : " ")}
        </p>
        {error && !sheet ? (
          <p role="alert" className="mt-1 px-1 text-[13px] font-semibold text-red">
            {error}
          </p>
        ) : null}
        <div className="mt-3">
          <StakeLabels />
        </div>
        <p className="mt-3 px-1 text-[12px] text-sub">{STAKE_RISK}</p>
        <PillButton size="lg" className="mt-4" disabled={amountBase === null || amountBase === 0n || Boolean(inputError) || busy} onClick={review}>
          {busy ? "Getting a quote…" : "Review"}
        </PillButton>
      </Sheet>

      {built && solMyr ? (
        <ApproveSheet
          open={sheet}
          onClose={() => setSheet(false)}
          title={isStake ? "Confirm stake" : "Confirm unstake"}
          head={
            <>
              <Orb tone="teal" size="md">
                <Coins size={20} weight="fill" />
              </Orb>
              <div>
                <p className="text-[17px] font-bold">{isStake ? "SOL to JupSOL" : "JupSOL to SOL"}</p>
                <p className="text-[13px] text-sub">Swap on Jupiter · in your own wallet</p>
              </div>
            </>
          }
          amountSen={lamportsToSen(builtLamports, solMyr)}
          summary={`${sol(built.inBase)} ${inUnit} for at least ${sol(built.minOutBase)} ${outUnit}`}
          rows={[
            { label: "You swap", value: `${sol(built.inBase)} ${inUnit}` },
            { label: "Minimum received", value: `${sol(built.minOutBase)} ${outUnit}` },
            { label: "Slippage", value: `${formatBps(built.slippageBps)} max` },
            { label: "Network fee", value: networkFeeLabel(false) },
          ]}
          details={[
            { label: "Expected", value: `${sol(built.outBase)} ${outUnit}` },
            { label: "Route", value: built.route },
            { label: "Pool rate", value: pool ? `1 JupSOL = ${solPerJupsolText(pool)} SOL` : "unavailable" },
            { label: "Below pool rate", value: gap === null ? "unavailable" : formatBps(gap) },
            { label: "Amount in (base units)", value: built.inBase },
            { label: "Minimum out (base units)", value: built.minOutBase },
            { label: "Quote", value: "Jupiter, refreshed every 30 s" },
          ]}
          notice={
            <div className="flex flex-col gap-2">
              {poolRateWarning(gap) ? (
                <p role="alert" className="flex items-start gap-2 rounded-2xl px-3 py-2.5 text-[13px] font-semibold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
                  <Warning size={18} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>
                    This swap gives {formatBps(gap ?? 0)} less {outUnit} than the stake pool rate. A smaller amount or waiting may get a better price.
                  </span>
                </p>
              ) : null}
              <StakeLabels />
              <p className="px-1 text-[12px] text-sub">{STAKE_RISK}</p>
            </div>
          }
          checks={built.simulation.ok ? { ok: true, text: `Test run: at least ${sol(built.minOutBase)} ${outUnit} lands in your own wallet` } : undefined}
          simulation={{ ran: true, ok: built.simulation.ok, error: built.simulation.error }}
          confirmLabel={isStake ? "Stake SOL" : "Unstake"}
          onConfirm={confirm}
          busy={busy || requoting}
          status={requoting ? "Getting a fresh quote…" : status}
          error={error}
        />
      ) : null}
    </>
  );
}
