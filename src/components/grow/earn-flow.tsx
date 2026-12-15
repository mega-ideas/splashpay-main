"use client";

import { networkFeeLabel } from "@/lib/fees";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDown, ArrowUp, Plant, Sparkle } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { ApproveSheet } from "@/components/pay/approve-sheet";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useBalances, useJson, usePrices } from "@/lib/client/hooks";
import { arrivedAt, buildTooOldToSign, STALE_BUILD_MESSAGE } from "@/lib/client/tx-errors";
import { pollRecord, proofJson, releaseHoldQuietly, useWalletProof } from "@/lib/client/wallet-proof";
import { base64ToBytes, waitForSignature } from "@/lib/client/pay";
import { formatBps } from "@/lib/earn";
import { formatUnits, parseDecimal, usdBaseToSen } from "@/lib/money";
import { EASE } from "@/lib/motion";
import { solscanTx } from "@/lib/config";
import { EARN_BLOCK_TEXT, EARN_RISK, earnBlock } from "@/lib/yields";
import { cn } from "@/lib/cn";

// Jupiter Lend USDC deposit and withdraw for the Grow sub-pages (Your Earn,
// vault detail). Same endpoints and checks as the Grow tab: the server builds
// and simulates the transaction (/api/earn/build), the user signs it in their
// own wallet, and we wait for Solana to confirm it.

export interface EarnResponse {
  available: boolean;
  reason: string | null;
  vault: { jlMint: string; rateBps: number; supplyBps: number; rewardsBps: number; totalAssetsBase: string; withdrawableBase: string | null };
  avg30dBps: number | null;
  position: { sharesBase: string; underlyingBase: string } | null;
  earnedBase: string | null;
  /** When the server read the vault rate. */
  asOf?: string;
}

interface BuiltEarn {
  wire: string;
  kind: "deposit" | "withdraw";
  amountBase: string;
  simulation: { ok: boolean; error: string | null };
  holdId?: string;
}

/** ", 8 Dec 2026" from when the server read the rate, or nothing. */
function rateDate(iso: string | undefined): string {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? "" : `, ${new Date(t).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" })}`;
}

export function usdc(base: string | bigint, frac = 2) {
  return formatUnits(BigInt(base), 6, frac);
}

/** Everything an Earn screen reads: the vault, your position, wallet USDC and the RM rate. */
export function useEarn() {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const earn = useJson<EarnResponse>(`/api/earn${address ? `?owner=${address}` : ""}`, { refreshMs: 60_000 });
  const balances = useBalances(address);
  const prices = usePrices();
  const d = earn.data;
  return {
    wallet,
    address,
    earn,
    balances,
    d,
    live: Boolean(d?.available),
    walletUsdc: BigInt(balances.data?.tokens.find((t) => t.symbol === "USDC")?.base ?? "0"),
    position: BigInt(d?.position?.underlyingBase ?? "0"),
    rate: prices.data ? BigInt(prices.data.myrPerUsdc) : null,
    /** Coin images from CoinGecko (runtime URLs, never bundled), by symbol. */
    images: prices.data?.images ?? {},
  };
}

export type EarnState = ReturnType<typeof useEarn>;

/**
 * Add / Withdraw buttons with the amount sheet, approve sheet and result.
 * `prefillAll` opens the Add sheet with the whole wallet USDC filled in: the
 * café's "Move today's USDC to Earn" link and Zeke land here (/grow?deposit=all).
 */
export function EarnActions({
  state,
  addLabel = "Add USDC",
  prefillAll = false,
  onDone,
}: {
  state: EarnState;
  addLabel?: string;
  prefillAll?: boolean;
  /** Called once a deposit or withdrawal lands, e.g. to settle the main card. */
  onDone?: (kind: "deposit" | "withdraw") => void;
}) {
  const { wallet, address, earn, balances, d, live, walletUsdc, position, rate } = state;
  const getProof = useWalletProof();
  const [entry, setEntry] = useState<"deposit" | "withdraw" | null>(null);
  const [value, setValue] = useState("");
  const [useAll, setUseAll] = useState(false);
  // ?deposit=all: open the Add sheet with all the wallet's USDC once, as soon
  // as Earn is live, you're signed in and the wallet balance has loaded.
  const [prefilled, setPrefilled] = useState(false);
  if (prefillAll && !prefilled && live && address && balances.data) {
    setPrefilled(true);
    setEntry("deposit");
    setUseAll(true);
  }
  const [built, setBuilt] = useState<BuiltEarn | null>(null);
  // When that build arrived, on this device's clock. Checked before signing:
  // the blockhash inside it is only good for about a minute.
  const [builtAt, setBuiltAt] = useState<number | null>(null);
  const [sheet, setSheet] = useState(false);
  // Once the wallet has signed, the deposit stays held even if the sheet closes.
  const [signed, setSigned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ kind: "deposit" | "withdraw"; amountBase: string; signature: string; confirmed: boolean } | null>(null);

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
  if (amountBase !== null && !rate) inputError = "Prices are unavailable right now. Try again in a minute.";
  if (amountBase !== null && amountBase !== "max" && amountBase > limit) inputError = entry === "deposit" ? "More than the USDC in your wallet." : "More than you have in Earn.";
  const shownBase = amountBase === "max" ? position : amountBase;
  const block = earnBlock({
    loading: earn.loading,
    error: !earn.loading && !d,
    live,
    signedIn: Boolean(address),
    signInConfigured: wallet.configured,
    positionBase: position,
  });

  function open(kind: "deposit" | "withdraw") {
    setEntry(kind);
    setUseAll(false);
    setValue("");
    setError(null);
  }

  async function review() {
    if (!address || !entry || amountBase === null) return;
    setBusy(true);
    setError(null);
    try {
      // A deposit holds its amount against your daily limit, so the server checks it's your wallet.
      const proof = await getProof();
      const b = await proofJson<BuiltEarn>("/api/earn/build", proof, { kind: entry, owner: address, amountBase: amountBase === "max" ? "max" : amountBase.toString() });
      setBuilt(b);
      setBuiltAt(arrivedAt());
      setSigned(false);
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
    // Never hand the wallet a transaction the network will refuse. Past the
    // window it fails as "Something went wrong" over a retry button that
    // re-sends the same dead transaction, and our own Cancel is disabled by
    // then because a payment is in flight. Stopping here, before `busy`, is
    // what keeps this sheet answerable.
    if (buildTooOldToSign(builtAt, arrivedAt())) {
      setError(STALE_BUILD_MESSAGE);
      return;
    }
    setBusy(true);
    setError(null);
    setStatus("Waiting for your approval…");
    let signature: string;
    try {
      signature = await wallet.signAndSend(base64ToBytes(built.wire));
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
      if (built.kind === "deposit" && result === "confirmed") {
        // Count it toward today's limit (best effort: the build's hold covers the next minutes).
        const proof = await getProof().catch(() => null);
        if (proof) void pollRecord(() => proofJson<{ status: string }>("/api/earn/record", proof, { signature })).catch(() => undefined);
      }
      setSheet(false);
      setDone({ kind: built.kind, amountBase: built.amountBase, signature, confirmed: result === "confirmed" });
      setValue("");
      setUseAll(false);
      earn.reload();
      balances.reload();
      onDone?.(built.kind);
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't confirm it yet. Check Recent activity before trying again.");
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  return (
    <>
      <AnimatePresence>
        {done ? (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.32, ease: EASE.signature }}>
            <GlassCard rise={false} className="flex items-center gap-3 p-4" style={{ background: "var(--chip-green-bg)" }}>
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

      <div data-rise className="grid grid-cols-2 gap-3">
        <PillButton size="lg" disabled={!live || !address} onClick={() => open("deposit")}>
          <ArrowDown size={20} weight="bold" /> {addLabel}
        </PillButton>
        <PillButton size="lg" variant="secondary" disabled={!live || !address || position === 0n} onClick={() => open("withdraw")}>
          <ArrowUp size={20} weight="bold" /> Withdraw
        </PillButton>
      </div>
      {(block && block.kind !== "loading") || (!address && wallet.configured) ? (
        <div data-rise className="-mt-2 flex flex-col items-start">
          {block?.kind === "signin" ? (
            <button type="button" onClick={wallet.login} className="min-h-11 px-1 text-left text-[14px] font-semibold text-teal">
              {EARN_BLOCK_TEXT.signin}
            </button>
          ) : block && block.kind !== "loading" ? (
            <p className="px-1 py-1 text-[13px] text-sub">{EARN_BLOCK_TEXT[block.kind]}</p>
          ) : null}
          {!address && wallet.configured && block?.kind !== "signin" ? (
            <button type="button" onClick={wallet.login} className="min-h-11 px-1 text-left text-[14px] font-semibold text-teal">
              Sign in to use Earn
            </button>
          ) : null}
        </div>
      ) : null}

      <Sheet open={entry !== null} onClose={() => setEntry(null)} title={entry === "withdraw" ? "Withdraw from Earn" : "Add USDC to Earn"}>
        <p className="text-[14px] text-sub">
          {entry === "withdraw" ? `You have ${usdc(position)} USDC in Earn.` : `You have ${usdc(walletUsdc)} USDC in your wallet.`}
          {prefilled && useAll && entry === "deposit" ? " All of it is filled in." : ""}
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
          {inputError ?? (shownBase && rate ? `About RM ${formatUnits(usdBaseToSen(shownBase, rate), 2, 2)}${d ? ` · today ${formatBps(d.vault.rateBps)} a year` : ""}` : " ")}
        </p>
        {error && !sheet ? (
          <p role="alert" className="mt-1 px-1 text-[13px] font-semibold text-red">
            {error}
          </p>
        ) : null}
        <p className="mt-3 px-1 text-[12px] text-sub">{EARN_RISK}</p>
        <PillButton size="lg" className="mt-4" disabled={amountBase === null || amountBase === 0n || Boolean(inputError) || busy} onClick={review}>
          {busy ? "Preparing…" : "Review"}
        </PillButton>
      </Sheet>

      {built && d ? (
        <ApproveSheet
          open={sheet}
          onClose={() => {
            if (!signed) releaseHoldQuietly(address, built.holdId);
            setSheet(false);
          }}
          title={built.kind === "deposit" ? "Add to Earn" : "Withdraw"}
          head={
            <>
              <Orb tone="green" size="md">
                <Plant size={20} weight="fill" />
              </Orb>
              <div>
                <p className="text-[17px] font-bold">Jupiter Lend USDC</p>
                <p className="text-[13px] text-sub">Today {formatBps(d.vault.rateBps)} a year · variable · Jupiter Lend{rateDate(d.asOf)}</p>
              </div>
            </>
          }
          amountSen={usdBaseToSen(BigInt(built.amountBase), rate ?? 0n)}
          summary={`${usdc(built.amountBase)} USDC ${built.kind === "deposit" ? "from your wallet" : "back to your wallet"}`}
          rows={[
            { label: built.kind === "deposit" ? "From" : "To", value: "Your Splashz wallet" },
            { label: "Vault", value: "Jupiter Lend USDC" },
            { label: "Network fee", value: networkFeeLabel() },
          ]}
          details={[
            { label: "Amount (base units)", value: built.amountBase },
            { label: "Rate source", value: "Jupiter Lend API" },
          ]}
          notice={<p className="px-1 text-[12px] text-sub">{EARN_RISK}</p>}
          checks={built.simulation.ok ? { ok: true, text: "Test run: your USDC moves by exactly this amount" } : undefined}
          simulation={{ ran: true, ok: built.simulation.ok, error: built.simulation.error }}
          confirmLabel={built.kind === "deposit" ? "Add to Earn" : "Withdraw"}
          onConfirm={confirm}
          busy={busy}
          status={status}
          error={error}
        />
      ) : null}
    </>
  );
}
