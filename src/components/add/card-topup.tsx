"use client";

import { useState } from "react";
import { AppleLogo, CreditCard, ShieldCheck } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { CARD_METHOD_LABEL, TOPUP_MAX, TOPUP_MIN, TOPUP_PRESETS, parseTopUpAmount, type CardMethod, type TopUpCurrency } from "@/lib/card-topup";
import { publicConfig } from "@/lib/config";
import { cn } from "@/lib/cn";

const CURRENCY_LABEL: Record<TopUpCurrency, string> = { myr: "MYR", usd: "USD", sgd: "SGD", idr: "IDR", thb: "THB", php: "PHP" };

/**
 * Add money with a debit card or Apple Pay. A licensed card provider (through
 * Privy) takes the payment, checks ID itself and sends USDC to the person's
 * own wallet; the Deposits list below picks it up when it lands. Off, or on
 * devnet, it says "Coming soon" and opens nothing.
 */
export function CardTopUp({ currency = "myr" }: { currency?: TopUpCurrency }) {
  const wallet = useSplashWallet();
  const on = publicConfig.cardTopUp;
  const [amount, setAmount] = useState<string>(String(TOPUP_PRESETS[1]));
  const [busy, setBusy] = useState<CardMethod | null>(null);
  const [note, setNote] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const parsed = parseTopUpAmount(amount);
  const unit = CURRENCY_LABEL[currency];

  async function start(method: CardMethod) {
    if (parsed === null) return;
    setBusy(method);
    setNote(null);
    try {
      const status = await wallet.addFundsWithCard({ method, currency, amount: parsed });
      setNote({
        tone: "ok",
        text: status === "confirmed" ? "Paid. Your USDC is on its way to your wallet." : "Payment sent to the card provider. Your USDC shows below when it lands.",
      });
    } catch {
      setNote({ tone: "err", text: "No money moved. The card payment was closed or didn't go through." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section data-rise aria-labelledby="card-topup-h">
      <h2 id="card-topup-h" className="mb-2 px-1 text-[13px] font-semibold text-sub">
        With a debit card or Apple Pay
      </h2>
      <GlassCard rise={false} className="flex flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <Orb tone="blue" size="md">
            <CreditCard size={20} weight="fill" />
          </Orb>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-[16px] font-semibold">
              Buy USDC with your card
              {on ? null : (
                <span className="rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
                  Coming soon
                </span>
              )}
            </span>
            <span className="mt-0.5 block text-[13px] text-sub">Straight to your own wallet. A licensed card provider runs the payment and checks your ID; Splashz never sees your card.</span>
          </span>
        </div>

        {on ? (
          <>
            <div role="radiogroup" aria-label="Amount" className="flex gap-2">
              {TOPUP_PRESETS.map((p) => {
                const active = amount === String(p);
                return (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setAmount(String(p))}
                    className={cn("press min-h-11 flex-1 rounded-full border text-[15px] font-semibold", active ? "border-ink" : "border-line text-sub")}
                  >
                    {unit} {p}
                  </button>
                );
              })}
            </div>
            <label className="flex min-h-11 items-center gap-2 rounded-2xl px-3" style={{ background: "var(--surface-2)" }}>
              <span className="text-[14px] text-sub">Other amount ({unit})</span>
              <input
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, "").slice(0, 7))}
                className="tabular min-w-0 flex-1 bg-transparent text-right text-[16px] font-semibold outline-none"
                aria-describedby="card-topup-limits"
              />
            </label>
            <p id="card-topup-limits" className={cn("px-1 text-[12px]", parsed === null ? "text-red" : "text-sub")}>
              {unit} {TOPUP_MIN} to {unit} {TOPUP_MAX.toLocaleString("en-MY")}. The card provider shows its fee and rate before you pay.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <PillButton disabled={parsed === null || busy !== null} onClick={() => void start("apple_pay")}>
                <AppleLogo size={18} weight="fill" aria-hidden="true" />
                {busy === "apple_pay" ? "Opening…" : CARD_METHOD_LABEL.apple_pay}
              </PillButton>
              <PillButton variant="secondary" disabled={parsed === null || busy !== null} onClick={() => void start("card")}>
                <CreditCard size={18} aria-hidden="true" />
                {busy === "card" ? "Opening…" : CARD_METHOD_LABEL.card}
              </PillButton>
            </div>
          </>
        ) : null}

        {note ? (
          <p role="status" className="rounded-2xl px-3 py-2 text-[13px]" style={{ background: note.tone === "ok" ? "var(--chip-green-bg)" : "var(--chip-red-bg)", color: note.tone === "ok" ? "var(--green-text)" : "var(--red-text)" }}>
            {note.text}
          </p>
        ) : null}
        <p className="flex items-start gap-1.5 text-[12px] text-sub">
          <ShieldCheck size={14} className="mt-px shrink-0" aria-hidden="true" />
          Splashz never holds your money. Card payments go from the provider to your wallet.
        </p>
      </GlassCard>
    </section>
  );
}
