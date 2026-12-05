"use client";

import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { ArrowDown, ArrowUp, Info, Lightning, Plant, Sparkle, WarningCircle } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { RiseIn } from "@/components/glass/rise";
import { PillButton } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { ApproveSheet } from "@/components/pay/approve-sheet";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { postJson, useBalances, useJson, usePrices } from "@/lib/client/hooks";
import { base64ToBytes, waitForSignature } from "@/lib/client/pay";
import { formatBps } from "@/lib/earn";
import { formatUnits, parseDecimal, usdBaseToSen } from "@/lib/money";
import { EASE } from "@/lib/motion";
import { solscanTx } from "@/lib/config";
import { cn } from "@/lib/cn";

interface EarnResponse {
  available: boolean;
  reason: string | null;
  vault: { jlMint: string; rateBps: number; supplyBps: number; rewardsBps: number; totalAssetsBase: string; withdrawableBase: string | null };
  avg30dBps: number | null;
  position: { sharesBase: string; underlyingBase: string } | null;
  earnedBase: string | null;
}

interface BuiltEarn {
  wire: string;
  kind: "deposit" | "withdraw";
  amountBase: string;
  simulation: { ok: boolean; error: string | null };
}

const RISK =
  "Interest-based, not Shariah. The rate changes and isn't guaranteed. Jupiter Lend is a smart-contract protocol: contracts can fail and you could lose money. Splash never holds your money.";

function BreathingOrb() {
  const ref = useRef<HTMLDivElement>(null);
  // Ambient layer: a slow breath on the Earn orb. Off under reduced motion.
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.to(ref.current, { scale: 1.05, duration: 2.6, ease: "sine.inOut", yoyo: true, repeat: -1 });
      });
      return () => mm.revert();
    },
    { scope: ref },
  );
  return (
    <div ref={ref}>
      <Orb tone="green" size="xl">
        <Plant size={40} weight="fill" />
      </Orb>
    </div>
  );
}

function usdc(base: string | bigint, frac = 2) {
  return formatUnits(BigInt(base), 6, frac);
}

export function GrowScreen() {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const params = useSearchParams();
  const earn = useJson<EarnResponse>(`/api/earn${address ? `?owner=${address}` : ""}`, { refreshMs: 60_000 });
  const balances = useBalances(address);
  const prices = usePrices();

  const fromCafe = params.get("deposit") === "all";
  const [about, setAbout] = useState(false);
  const [entry, setEntry] = useState<"deposit" | "withdraw" | null>(fromCafe ? "deposit" : null);
  const [value, setValue] = useState("");
  const [useAll, setUseAll] = useState(fromCafe);
  const [built, setBuilt] = useState<BuiltEarn | null>(null);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ kind: "deposit" | "withdraw"; amountBase: string; signature: string; confirmed: boolean } | null>(null);

  const d = earn.data;
  const live = Boolean(d?.available);
  const walletUsdc = BigInt(balances.data?.tokens.find((t) => t.symbol === "USDC")?.base ?? "0");
  const position = BigInt(d?.position?.underlyingBase ?? "0");
  const rate = prices.data ? BigInt(prices.data.myrPerUsdc) : null;

  let amountBase: bigint | "max" | null = null;
  let inputError: string | null = null;
  if (entry === "withdraw" && useAll) amountBase = "max";
  else if (entry === "deposit" && useAll) amountBase = walletUsdc;
  else if (value) {
    try {
      amountBase = parseDecimal(value, 6);
    } catch {
      inputError = "Enter an amount like 10 or 10.50.";
    }
  }
  const limit = entry === "deposit" ? walletUsdc : position;
  if (amountBase !== null && amountBase !== "max" && amountBase > limit) inputError = entry === "deposit" ? "More than the USDC in your wallet." : "More than you have in Earn.";
  const shownBase = amountBase === "max" ? position : amountBase;

  async function review() {
    if (!address || !entry || amountBase === null) return;
    setBusy(true);
    setError(null);
    try {
      const b = await postJson<BuiltEarn>("/api/earn/build", { kind: entry, owner: address, amountBase: amountBase === "max" ? "max" : amountBase.toString() });
      setBuilt(b);
      setEntry(null);
      setSheet(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't prepare that.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!built) return;
    setBusy(true);
    setError(null);
    setStatus("Waiting for your approval…");
    try {
      const signature = await wallet.signAndSend(base64ToBytes(built.wire));
      setStatus("Checking on Solana…");
      const result = await waitForSignature(signature);
      if (result === "failed") throw new Error("Solana rejected the transaction. No money moved.");
      setSheet(false);
      setDone({ kind: built.kind, amountBase: built.amountBase, signature, confirmed: result === "confirmed" });
      setValue("");
      setUseAll(false);
      earn.reload();
      balances.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't go through. No money moved.");
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  return (
    <RiseIn className="flex flex-col gap-4">
      <header data-rise className="flex items-center justify-between pt-2">
        <h1 className="text-[28px] font-bold tracking-tight">Grow</h1>
        <button type="button" onClick={() => setAbout(true)} aria-label="About Earn" className="glass press grid h-12 w-12 place-items-center rounded-full" style={{ borderRadius: 999 }}>
          <Info size={22} />
        </button>
      </header>

      {d && !live ? (
        <GlassCard data-rise className="flex items-start gap-3 p-4" style={{ background: "var(--chip-gold-bg)" }}>
          <WarningCircle size={22} weight="fill" className="mt-0.5 shrink-0 text-gold" />
          <p className="text-[14px]">
            <strong>Mainnet only.</strong> {d.reason} The rates below are live from mainnet.
          </p>
        </GlassCard>
      ) : null}

      <AnimatePresence>
        {done ? (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.32, ease: EASE.signature }}>
            <GlassCard className="flex items-center gap-3 p-4" style={{ background: "var(--chip-green-bg)" }}>
              <Sparkle size={22} weight="fill" className="shrink-0 text-green" />
              <p className="flex-1 text-[14px]">
                <strong>
                  {done.kind === "deposit" ? "Added" : "Withdrew"} {usdc(done.amountBase)} USDC
                </strong>
                {done.confirmed ? "" : " · still confirming"}
              </p>
              <a href={solscanTx(done.signature)} target="_blank" rel="noreferrer" className="text-[13px] font-semibold text-teal underline-offset-2 hover:underline">
                Solscan
              </a>
            </GlassCard>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <GlassCard data-rise strong className="flex items-center gap-4 p-5">
        <div className="min-w-0 flex-1">
          <p className="text-[14px] text-sub">{position > 0n ? "Earning now" : "Earn on USDC"}</p>
          {earn.loading ? (
            <div className="my-2 h-12 w-40 animate-pulse rounded-xl" style={{ background: "var(--chip-neutral-bg)" }} />
          ) : (
            <p className="amount text-[48px] leading-tight">
              {position > 0n ? usdc(position) : d ? formatBps(d.vault.rateBps) : "–"}
            </p>
          )}
          <p className="text-[14px] font-semibold text-green">
            {position > 0n
              ? `${d?.earnedBase ? `+${usdc(d.earnedBase, 4)} USDC earned · ` : ""}${d ? formatBps(d.vault.rateBps) : ""} a year now`
              : "A year now, on Jupiter Lend. Withdraw any time."}
          </p>
          {position > 0n && rate ? <p className="text-[13px] text-sub">About RM {formatUnits(usdBaseToSen(position, rate), 2, 2)}</p> : null}
        </div>
        <BreathingOrb />
      </GlassCard>

      <div data-rise className="grid grid-cols-2 gap-3">
        <PillButton
          size="lg"
          disabled={!live || !address}
          onClick={() => {
            setEntry("deposit");
            setUseAll(false);
            setError(null);
          }}
        >
          <ArrowDown size={20} weight="bold" /> Add USDC
        </PillButton>
        <PillButton
          size="lg"
          variant="secondary"
          disabled={!live || !address || position === 0n}
          onClick={() => {
            setEntry("withdraw");
            setUseAll(false);
            setError(null);
          }}
        >
          <ArrowUp size={20} weight="bold" /> Withdraw
        </PillButton>
      </div>
      {!address && wallet.configured ? (
        <button data-rise type="button" onClick={wallet.login} className="px-1 text-left text-[14px] font-semibold text-teal">
          Sign in to see your Earn
        </button>
      ) : null}

      <GlassCard data-rise className="flex items-center gap-3 p-4 opacity-80" aria-disabled="true">
        <Orb tone="gold" size="md">
          <Lightning size={20} weight="fill" />
        </Orb>
        <div className="flex-1">
          <p className="text-[16px] font-bold">Pay from Earn</p>
          <p className="text-[13px] text-sub">Your money earns until the second you pay</p>
        </div>
        <span className="rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
          Coming soon
        </span>
      </GlassCard>

      <p data-rise className="px-1 text-[14px] font-semibold text-sub">
        Explore vaults · 30-day average
      </p>
      <GlassCard data-rise className="px-4 py-1">
        <div className="flex min-h-[68px] items-center gap-3 py-3">
          <Orb tone="green" size="md">
            <Plant size={20} weight="fill" />
          </Orb>
          <div className="flex-1">
            <p className="text-[16px] font-bold">Jupiter Lend USDC</p>
            <p className="text-[13px] text-sub">Variable rate · withdraw any time</p>
          </div>
          <div className="text-right">
            <p className="tabular text-[17px] font-bold">{d?.avg30dBps != null ? formatBps(d.avg30dBps) : d ? formatBps(d.vault.rateBps) : "–"}</p>
            <p className="text-[11px] text-sub">{d?.avg30dBps != null ? "30-day avg" : "now"}</p>
          </div>
        </div>
        <div className="flex min-h-[60px] items-center gap-3 border-t border-line py-3 opacity-70">
          <Orb tone="violet" size="md">
            <Plant size={20} weight="fill" />
          </Orb>
          <p className="flex-1 text-[15px] font-semibold">More vaults</p>
          <span className="rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "var(--chip-neutral-bg)" }}>
            Coming soon
          </span>
        </div>
      </GlassCard>

      <p data-rise className="px-1 text-[12px] leading-relaxed text-sub">
        {RISK} Rate: Jupiter Lend. 30-day average: DeFiLlama.
      </p>

      <Sheet open={about} onClose={() => setAbout(false)} title="About Earn">
        <ul className="flex flex-col gap-3 text-[15px]">
          <li>Your USDC goes into Jupiter Lend&apos;s USDC vault from your own wallet. You get vault shares back, in your name.</li>
          <li>The rate comes from borrowers paying interest, so it moves every day. Today: {d ? formatBps(d.vault.rateBps) : "–"} a year.</li>
          <li>
            <strong>Interest-based, not Shariah.</strong> For Shariah-compliant options, funds from a licensed fund manager are coming soon.
          </li>
          <li>Jupiter Lend is a smart-contract protocol. Contracts can fail, and withdrawals can wait if the vault is short of cash.</li>
          <li>Splash never holds your money. Every deposit and withdrawal is a transaction you sign.</li>
        </ul>
        <PillButton size="lg" className="mt-5" onClick={() => setAbout(false)}>
          Got it
        </PillButton>
      </Sheet>

      {/* Amount entry */}
      <Sheet open={entry !== null} onClose={() => setEntry(null)} title={entry === "withdraw" ? "Withdraw from Earn" : "Add USDC to Earn"}>
        <p className="text-[14px] text-sub">
          {entry === "withdraw" ? `You have ${usdc(position)} USDC in Earn.` : `You have ${usdc(walletUsdc)} USDC in your wallet.`}
          {fromCafe && entry === "deposit" ? " Today's USDC takings are filled in." : ""}
        </p>
        <div className="glass mt-3 flex items-center gap-2 p-1.5 pl-4" style={{ borderRadius: 18 }}>
          <input
            value={useAll ? usdc(entry === "withdraw" ? position : walletUsdc, 6) : value}
            onChange={(e) => {
              setUseAll(false);
              setValue(e.target.value.replace(/[^\d.]/g, ""));
            }}
            inputMode="decimal"
            placeholder="0.00"
            aria-label="USDC amount"
            className="amount min-h-12 min-w-0 flex-1 bg-transparent text-[28px] outline-none"
          />
          <span className="text-[15px] font-semibold text-sub">USDC</span>
          <button type="button" onClick={() => setUseAll(true)} className={cn("press min-h-11 rounded-full px-4 text-[14px] font-semibold", useAll ? "btn-primary" : "btn-secondary")}>
            Max
          </button>
        </div>
        <p className={cn("mt-2 px-1 text-[13px]", inputError ? "font-semibold text-red" : "text-sub")}>
          {inputError ?? (shownBase && rate ? `About RM ${formatUnits(usdBaseToSen(shownBase, rate), 2, 2)} · ${d ? formatBps(d.vault.rateBps) : ""} a year now` : " ")}
        </p>
        {error ? (
          <p role="alert" className="mt-1 px-1 text-[13px] font-semibold text-red">
            {error}
          </p>
        ) : null}
        <p className="mt-3 px-1 text-[12px] text-sub">{RISK}</p>
        <PillButton size="lg" className="mt-4" disabled={amountBase === null || amountBase === 0n || Boolean(inputError) || busy} onClick={review}>
          {busy ? "Preparing…" : "Review"}
        </PillButton>
      </Sheet>

      {built && d ? (
        <ApproveSheet
          open={sheet}
          onClose={() => setSheet(false)}
          title={built.kind === "deposit" ? "Add to Earn" : "Withdraw"}
          head={
            <>
              <Orb tone="green" size="md">
                <Plant size={20} weight="fill" />
              </Orb>
              <div>
                <p className="text-[17px] font-bold">Jupiter Lend USDC</p>
                <p className="text-[13px] text-sub">{formatBps(d.vault.rateBps)} a year now · variable</p>
              </div>
            </>
          }
          amountSen={rate ? usdBaseToSen(BigInt(built.amountBase), rate) : 0n}
          summary={`${usdc(built.amountBase)} USDC ${built.kind === "deposit" ? "from your wallet" : "back to your wallet"}`}
          rows={[
            { label: built.kind === "deposit" ? "From" : "To", value: "Your Splash wallet" },
            { label: "Vault", value: "Jupiter Lend USDC" },
            { label: "Network fee", value: "Paid by Splash" },
          ]}
          details={[
            { label: "Amount (base units)", value: built.amountBase },
            { label: "Rate source", value: "Jupiter Lend API" },
          ]}
          notice={<p className="px-1 text-[12px] text-sub">{RISK}</p>}
          checks={{ ok: true, text: "Test run: your USDC moves by exactly this amount" }}
          simulation={{ ran: true, ok: built.simulation.ok, error: built.simulation.error }}
          confirmLabel={built.kind === "deposit" ? "Add to Earn" : "Withdraw"}
          onConfirm={confirm}
          busy={busy}
          status={status}
          error={error}
        />
      ) : null}
    </RiseIn>
  );
}
