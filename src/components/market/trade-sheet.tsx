"use client";

import { useEffect, useState } from "react";
import { Bank, CheckCircle, Warning } from "@/components/icons";
import { Sheet } from "@/components/glass/sheet";
import { PillButton } from "@/components/glass/pill-button";
import { useDisplayCurrency } from "@/lib/client/currency";
import { publicConfig } from "@/lib/config";
import { formatRinggit, formatUnits, parseRinggit } from "@/lib/money";
import { useWalletProof } from "@/lib/client/wallet-proof";
import { WALLET_PROOF_HEADER } from "@/lib/wallet-proof";

/**
 * Buying or selling a coin inside Splashz (16 Dec 2026).
 *
 * Splashz is not an exchange and does not hold the money, so this sheet is a
 * front door to one. Until an exchange is wired up it says exactly that and
 * points at the thing that does work, rather than showing a dead form or a
 * price nobody can trade on.
 */

interface QuoteOff {
  connected: false;
  reason: string;
}
interface QuoteOn {
  connected: true;
  symbol: string;
  side: "buy" | "sell";
  amountMinor: string;
  currency: string;
  units: string;
  feeMinor: string;
  venue: string;
}
type Quote = QuoteOn | QuoteOff;

export function TradeSheet({
  open,
  onClose,
  coinId,
  symbol,
  side,
  onRegulated,
}: {
  open: boolean;
  onClose: () => void;
  coinId: string;
  symbol: string;
  side: "buy" | "sell";
  onRegulated: () => void;
}) {
  const currency = useDisplayCurrency();
  // The answer is stamped with what it was asked about, so switching from Buy
  // to Sell shows the spinner again instead of briefly showing the old side's
  // answer - and nothing has to be cleared synchronously inside the effect.
  const key = `${symbol}:${side}:${currency}`;
  const [answer, setAnswer] = useState<{ key: string; quote: Quote } | null>(null);
  const quote = answer && answer.key === key ? answer.quote : null;

  useEffect(() => {
    if (!open) return;
    let live = true;
    const q = new URLSearchParams({ symbol, side, amountMinor: "0", currency });
    fetch(`/api/exchange?${q}`, { cache: "no-store" })
      .then((r) => r.json() as Promise<Quote>)
      .then((v) => {
        if (live) setAnswer({ key, quote: v });
      })
      .catch(() => {
        if (live) setAnswer({ key, quote: { connected: false, reason: "Couldn't reach Splashz. Nothing was bought or sold." } });
      });
    return () => {
      live = false;
    };
  }, [open, key, symbol, side, currency]);

  const title = side === "buy" ? `Buy ${symbol}` : `Sell ${symbol}`;

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="flex flex-col gap-3 px-3 pb-2">
        {quote === null ? (
          <div className="h-20 animate-pulse rounded-2xl" style={{ background: "var(--surface)" }} aria-label="Checking" />
        ) : quote.connected ? (
          <div className="flex flex-col gap-1">
            <p className="text-[15px]">
              {quote.units} {quote.symbol} through {quote.venue}.
            </p>
            <p className="text-[13px] text-sub">You approve and sign in your own wallet. Splashz never holds your money.</p>
          </div>
        ) : (
          <>
            <div className="flex items-start gap-3">
              <Warning size={22} weight="fill" className="mt-0.5 shrink-0 text-sub" aria-hidden="true" />
              <p className="text-[15px]">{quote.reason}</p>
            </div>
            <PillButton
              size="lg"
              className="w-full"
              onClick={() => {
                onClose();
                onRegulated();
              }}
            >
              <Bank size={20} aria-hidden="true" />
              Buy on a regulated exchange
            </PillButton>
            {publicConfig.demoTrading ? <Practice coinId={coinId} symbol={symbol} side={side} /> : null}
            <p className="text-[12.5px] text-sub">
              Splashz doesn&apos;t sell crypto and takes no fee. Whatever you buy lands in a wallet you own, and you can
              send it here.
            </p>
          </>
        )}
      </div>
    </Sheet>
  );
}

interface Filled {
  side: "buy" | "sell";
  symbol: string;
  units: string;
  senMoved: string;
  cashSen: string;
}

/**
 * The practice account, offered under the honest refusal rather than instead
 * of it.
 *
 * Real prices, real arithmetic, money that does not exist. It is kept in
 * ringgit rather than the display currency on purpose: converting a practice
 * balance through a second rate would put a number on screen that does not
 * match either the ledger or the price it filled at, and the one thing this
 * has to do is add up.
 */
function Practice({ coinId, symbol, side }: { coinId: string; symbol: string; side: "buy" | "sell" }) {
  const getProof = useWalletProof();
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [filled, setFilled] = useState<Filled | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function place() {
    setBusy(true);
    setError(null);
    try {
      let spendSen: string | undefined;
      if (side === "buy") {
        const sen = parseRinggit(amount);
        if (sen <= 0n) throw new Error("Enter an amount to trade.");
        spendSen = sen.toString();
      }
      const r = await fetch("/api/demo-trade", {
        method: "POST",
        headers: { "content-type": "application/json", [WALLET_PROOF_HEADER]: await getProof() },
        body: JSON.stringify({ coinId, symbol, side, ...(spendSen ? { spendSen } : { sell: "all" as const }) }),
      });
      const body = (await r.json()) as Filled & { error?: string };
      if (!r.ok) throw new Error(body.error ?? "That didn't go through.");
      setFilled(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't go through.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="practice-heading" className="flex flex-col gap-2 rounded-2xl p-3" style={{ background: "var(--surface)" }}>
      <h3 id="practice-heading" className="text-[14px] font-semibold">
        Practice account
      </h3>
      <p className="text-[12.5px] text-sub">
        Not real money, and no real order is placed. Prices are the live ones, so the sums are the sums. In ringgit.
      </p>
      {filled ? (
        <div className="flex items-start gap-2">
          <CheckCircle size={20} weight="fill" className="mt-0.5 shrink-0 text-sub" aria-hidden="true" />
          <p className="text-[14px]">
            Practice {filled.side === "buy" ? "bought" : "sold"} {formatUnits(BigInt(filled.units), 8, 8)} {filled.symbol} for{" "}
            {formatRinggit(BigInt(filled.senMoved))}. Practice balance {formatRinggit(BigInt(filled.cashSen))}.
          </p>
        </div>
      ) : (
        <>
          {side === "buy" ? (
            <label className="flex flex-col gap-1">
              <span className="text-[12.5px] text-sub">Amount in ringgit</span>
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="100.00"
                aria-label="Practice amount in ringgit"
                className="h-11 rounded-xl px-3 text-[15px]"
                style={{ background: "var(--page)", color: "var(--ink)" }}
              />
            </label>
          ) : null}
          <PillButton size="lg" className="w-full" disabled={busy} onClick={place}>
            {busy ? "Working" : side === "buy" ? `Practice buy ${symbol}` : `Practice sell all ${symbol}`}
          </PillButton>
          {error ? <p className="text-[12.5px] text-sub">{error}</p> : null}
        </>
      )}
    </section>
  );
}
