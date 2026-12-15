"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle, CurrencyCircleDollar, Plus, UsersThree, WarningCircle } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { Amount } from "@/components/glass/amount";
import { PillButton } from "@/components/glass/pill-button";
import { QrCode } from "@/components/icons";
import { formatRinggit, formatUnits } from "@/lib/money";
import { canAfford, tableLabel } from "@/lib/orders/pay";
import { SPLIT_CHOICES } from "@/lib/orders/split";
import { publicConfig } from "@/lib/config";
import type { BalancesResponse } from "@/lib/client/hooks";
import type { PayOption, PayReview } from "@/server/orders";
import type { Check } from "@/server/quote";
import { cn } from "@/lib/cn";
import { TokenCheckChip } from "@/components/token-check/token-check-card";

// v7 "Pay the café": the order, the pay token (MYRC direct or USDC swapped
// to MYRC), what was checked, then one button to the approve sheet.

export interface OptionState {
  option: PayOption;
  amountBase: bigint | null;
  balanceBase: bigint | null;
  affordable: boolean;
  usable: boolean;
}

/** Each pay option with the user's balance and whether it can be picked. */
export function optionStates(review: PayReview, balances: BalancesResponse | null): OptionState[] {
  return review.options.map((option) => {
    const q = option.quote;
    const amountBase = q ? BigInt(q.pay.estimateBase) : null;
    const row = q && balances ? balances.tokens.find((t) => t.mint === q.pay.token.mint) : null;
    const balanceBase = balances ? BigInt(row?.base ?? "0") : null;
    const affordable = amountBase === null ? false : canAfford(balanceBase, amountBase);
    return { option, amountBase, balanceBase, affordable, usable: Boolean(option.available && q?.ok && affordable) };
  });
}

/**
 * What identifies one pay option.
 *
 * The mint, because "pay with anything" means two options can now share a
 * symbol - which is a trick people actually run, minting a token called
 * USDC and hoping a picker shows only the name. The symbol is a fallback
 * for an option with no mint to show, such as one that failed to quote.
 */
export function optionKey(o: Pick<PayOption, "mint" | "symbol">): string {
  return o.mint ?? o.symbol;
}

/**
 * The option a pick refers to.
 *
 * Options are identified by optionKey (the mint), never by symbol: "pay with
 * anything you hold" means two options can share a symbol, which is a trick
 * people actually run. This was comparing `picked` against `option.symbol`
 * while every other site - the radio's checked state, menu.tsx's guard,
 * defaultPick's return - used optionKey. A mint never equals a symbol, so the
 * lookup always missed, `current` was always null, and the café Pay button
 * could never enable: the hero flow could not be completed at all.
 */
export function pickedState(states: OptionState[], picked: string | null): OptionState | null {
  return states.find((s) => optionKey(s.option) === picked) ?? null;
}

/** The option to start on: MYRC if it can pay, else the first one that can. */
export function defaultPick(states: OptionState[]): string | null {
  const s = states.find((x) => x.usable && x.option.symbol === "MYRC") ?? states.find((x) => x.usable);
  return s ? optionKey(s.option) : null;
}

/** One "Checked before you pay" line per group: the first failure, or the first check. */
function groupLine(checks: Check[], group: Check["group"]): Check | null {
  const g = checks.filter((c) => c.group === group);
  return g.find((c) => !c.ok) ?? g[0] ?? null;
}

function CheckLine({ ok, text }: { ok: boolean; text: string }) {
  return (
    <li className="flex items-start gap-2.5 py-1.5 text-[14px]">
      {ok ? (
        <CheckCircle size={18} weight="fill" className="mt-px shrink-0 text-green" aria-label="Passed" />
      ) : (
        <WarningCircle size={18} weight="fill" className="mt-px shrink-0 text-red" aria-label="Failed" />
      )}
      <span className={ok ? "" : "font-semibold text-red"}>{text}</span>
    </li>
  );
}

export function PayReviewScreen({
  review,
  balances,
  picked,
  onPick,
  onBack,
  onPay,
  onPayWithQr,
  onSplit,
  busy,
  error,
}: {
  review: PayReview;
  balances: BalancesResponse | null;
  /** The chosen option's mint. */
  picked: string | null;
  onPick: (mint: string) => void;
  onBack: () => void;
  onPay: () => void;
  /** Make a payment QR instead, for a wallet that isn't this phone. */
  onPayWithQr: () => void;
  /** Split the bill into one QR per person (D53). */
  onSplit: (ways: number) => void;
  busy: boolean;
  error: string | null;
}) {
  const states = optionStates(review, balances);
  const current = pickedState(states, picked);
  const q = current?.option.quote ?? null;
  const anyAffordable = states.some((s) => s.option.available && s.option.quote && s.affordable);
  const broke = balances !== null && !anyAffordable && states.some((s) => s.option.available);
  // A token the checks called "Careful" can still be spent, but not by
  // accident: the person has to say they read the checks first. The tick
  // is keyed to the mint, so changing your mind about which token to use
  // asks again rather than carrying an old agreement onto a new token.
  const [acked, setAcked] = useState<string | null>(null);
  const needsAck = current?.option.check?.verdict === "careful";
  const ackDone = !needsAck || (current ? acked === optionKey(current.option) : true);
  const canPay = Boolean(current?.usable && review.shopWallet.ok) && ackDone && !busy;
  // A QR can only carry a payment the scanning wallet can make on its own.
  // A swap can't: Jupiter's route would have to be quoted against a wallet we
  // meet for the first time while it waits. Where the bill is paid in the
  // token the shop settles in, there's nothing to route.
  const canPayWithQr = Boolean(current?.option.quote?.ok && !current.option.quote.swap && review.shopWallet.ok) && !busy;

  const price = q ? groupLine(q.checks, "price") : null;
  const liquidity = q ? groupLine(q.checks, "liquidity") : null;

  return (
    <div className="flex flex-col gap-4">
      <header data-rise className="flex items-center gap-3">
        <button type="button" onClick={onBack} aria-label="Back to the menu" className="glass press grid h-12 w-12 place-items-center rounded-full" style={{ borderRadius: 999 }}>
          <ArrowLeft size={22} />
        </button>
        <h1 className="text-[22px] font-bold leading-tight">Pay {review.shop.name}</h1>
      </header>

      <GlassCard strong className="p-5">
        <p className="text-[14px] text-sub">Your order · {tableLabel(review.shop.table)}</p>
        <Amount sen={review.totalSen} className="mt-1 text-[40px]" />
        <ul className="mt-3 border-t border-line pt-2">
          {review.lines.map((l) => (
            <li key={l.itemId} className="flex items-center justify-between gap-3 py-1.5 text-[15px]">
              <span>
                {l.qty} × {l.name}
              </span>
              <span className="tabular font-semibold">{formatRinggit(l.lineSen)}</span>
            </li>
          ))}
        </ul>
      </GlassCard>

      {/* D53, moved to the top on 16 Dec 2026. Splitting is a decision the
          table makes before anyone picks a token, not an afterthought under
          the Pay button - by the time you have scrolled past "Pay RM 104.75"
          you have already decided to pay it all yourself. */}
      {canPayWithQr && publicConfig.split ? (
        <GlassCard data-rise className="flex flex-col gap-2.5 p-4" aria-labelledby="split-heading">
          <div className="flex items-start gap-3">
            <Orb tone="teal" size="md">
              <UsersThree size={20} weight="fill" />
            </Orb>
            <div className="min-w-0 flex-1">
              <h2 id="split-heading" className="text-[16px] font-bold">
                Split the bill
              </h2>
              <p className="text-[13px] text-sub">
                Everyone gets their own code and pays from their own wallet.
              </p>
            </div>
          </div>
          <div role="group" aria-label="Split the bill between" className="flex gap-2">
            {SPLIT_CHOICES.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => onSplit(n)}
                disabled={busy || n > review.totalSen}
                aria-label={`Split between ${n} people`}
                className="glass press grid h-12 flex-1 place-items-center rounded-full text-[16px] font-bold disabled:opacity-40"
                style={{ borderRadius: 999 }}
              >
                {n}
              </button>
            ))}
          </div>
        </GlassCard>
      ) : null}

      <section data-rise aria-labelledby="pay-with">
        <h2 id="pay-with" className="mb-2 px-1 text-[15px] font-semibold text-sub">
          Pay with
        </h2>
        <div role="radiogroup" aria-labelledby="pay-with" className="flex flex-col gap-2">
          {states.map((s) => {
            const o = s.option;
            const oq = o.quote;
            const on = picked === optionKey(o);
            const sub = !o.available
              ? o.reason
              : !oq
                ? "Can't quote this right now"
                : !oq.ok
                  ? oq.reason
                  : o.check
                    ? (o.check.headline ?? `Sold for ${oq.settle.token.symbol} as you pay`)
                    : oq.swap
                      ? `Swapped to ${oq.settle.token.symbol} via Jupiter`
                      : "Direct · no conversion";
            return (
              <button
                key={optionKey(o)}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={!s.usable}
                onClick={() => onPick(optionKey(o))}
                className={cn(
                  "press flex min-h-16 w-full items-center gap-3 rounded-[18px] px-3.5 py-2.5 text-left disabled:opacity-55",
                  on ? "border-2 border-[var(--accent)] bg-[var(--chip-teal-bg)]" : "glass border border-line",
                )}
              >
                <Orb tone={o.symbol === "MYRC" ? "gold" : "blue"} size="md">
                  <CurrencyCircleDollar size={22} weight="fill" />
                </Orb>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[16px] font-bold">
                    {/* Symbol and amount stay one run of text: a flex gap is a
                        picture of a space, not a space, and screen readers and
                        tests both read "USDC2.98". */}
                    <span className="truncate tabular">
                      {o.symbol}
                      {oq && s.amountBase !== null ? ` ${formatUnits(s.amountBase, oq.pay.token.decimals, 2)}` : ""}
                    </span>
                    {o.check ? <TokenCheckChip verdict={o.check.verdict} /> : null}
                  </span>
                  <span className="block text-[13px] text-sub">{sub}</span>
                </span>
                {oq && s.balanceBase !== null ? (
                  <span className={cn("tabular shrink-0 text-right text-[13px]", s.affordable ? "text-sub" : "font-semibold text-red")}>
                    {s.affordable ? `${formatUnits(s.balanceBase, oq.pay.token.decimals, 2)} left` : "Not enough"}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {broke ? (
        <GlassCard className="flex items-center gap-3 p-4" role="status">
          <Orb tone="gold" size="md">
            <WarningCircle size={20} weight="fill" />
          </Orb>
          <div className="flex-1">
            <p className="text-[16px] font-bold">Not enough money for this order</p>
            <p className="text-[13px] text-sub">Add money to your wallet, then come back to pay.</p>
          </div>
          <Link href="/add" className="btn-secondary press inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-semibold">
            <Plus size={16} weight="bold" /> Add money
          </Link>
        </GlassCard>
      ) : null}

      <GlassCard className="p-4">
        <h2 className="text-[15px] font-semibold text-sub">Checked before you pay</h2>
        <ul className="mt-1">
          {price ? <CheckLine ok={price.ok} text={price.detail} /> : null}
          {liquidity ? <CheckLine ok={liquidity.ok} text={liquidity.detail} /> : null}
          <CheckLine ok={review.shopWallet.ok} text={review.shopWallet.detail} />
        </ul>
        <p className="mt-1 text-[12px] text-sub">Price and liquidity data by CoinGecko</p>
      </GlassCard>

      {error ? (
        <p role="alert" className="px-1 text-[14px] font-semibold text-red">
          {error}
        </p>
      ) : null}

      {needsAck && current ? (
        <GlassCard className="p-3.5">
          <label className="flex min-h-11 cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={acked === optionKey(current.option)}
              onChange={(e) => setAcked(e.target.checked ? optionKey(current.option) : null)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]"
            />
            <span className="text-[14px] leading-snug">
              I&apos;ve read the checks on {current.option.symbol}
              {current.option.check?.headline ? (
                <span className="mt-0.5 block text-[13px] text-sub">{current.option.check.headline}</span>
              ) : null}
            </span>
          </label>
        </GlassCard>
      ) : null}

      <div data-rise className="flex flex-col items-center gap-2">
        <PillButton size="lg" onClick={onPay} disabled={!canPay} aria-busy={busy}>
          {busy ? "Preparing your payment…" : `Pay ${formatRinggit(review.totalSen)}`}
        </PillButton>
        <p className="text-[13px] text-sub">You review and approve on the next step</p>
        {canPayWithQr ? (
          <button
            type="button"
            onClick={onPayWithQr}
            disabled={busy}
            className="press mt-1 flex min-h-12 items-center gap-2 rounded-full px-5 text-[15.5px] font-semibold disabled:opacity-45"
            style={{ color: "var(--accent)" }}
          >
            <QrCode size={19} weight="bold" aria-hidden="true" />
            Pay with QR instead
          </button>
        ) : null}

      </div>
    </div>
  );
}
