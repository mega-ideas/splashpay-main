"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CaretDown, CheckCircle, ShieldCheck, WarningCircle, SealCheck } from "@/components/icons";
import { Sheet } from "@/components/glass/sheet";
import { Amount } from "@/components/glass/amount";
import { PillButton } from "@/components/glass/pill-button";
import { EASE } from "@/lib/motion";
import { cn } from "@/lib/cn";
import { signingWindowClosed, walletStopped } from "@/lib/client/tx-errors";

/**
 * End a message with a full stop, unless it already ends in one of its own.
 *
 * The simulation messages are written without terminal punctuation because
 * they are also read mid-sentence. Here one is followed by another sentence,
 * so it needs the stop or the two run together.
 */
export function sentence(text: string): string {
  return /[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`;
}

/**
 * Re-render once a second while `on`, so elapsed-time checks stay true.
 *
 * Starts at 0 rather than the current time: every check below compares it
 * against a timestamp, so until the first tick arrives they all read as "no
 * time has passed", which is the safe answer. It also keeps the first render
 * free of a clock the server could not have agreed with.
 */
function useTicker(on: boolean): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [on]);
  return now;
}

export interface SheetRow {
  label: string;
  value: React.ReactNode;
}

/**
 * The one approve sheet (spec 5.1 step 6), reused by checkout, send and cash
 * out. It only offers the button when the transaction's test run passed;
 * otherwise it shows the reason and no button.
 */
export function ApproveSheet({
  open,
  onClose,
  title,
  head,
  amountSen,
  summary,
  rows,
  details,
  checks,
  notice,
  simulation,
  simulationNote,
  confirmLabel = "Confirm payment",
  onConfirm,
  busy,
  status,
  error,
  builtAt,
  onRestart,
  restarting,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  head: React.ReactNode;
  amountSen: number | bigint;
  summary?: React.ReactNode;
  rows: SheetRow[];
  details?: SheetRow[];
  checks?: { ok: boolean; text: string };
  /** Extra content above the checks (e.g. a first-time recipient check). */
  notice?: React.ReactNode;
  simulation: { ran: boolean; ok: boolean; error: string | null } | null;
  /** What the passed test run proved, e.g. "sends at most 4.47 USDC". */
  simulationNote?: string;
  confirmLabel?: string;
  onConfirm: () => void;
  busy?: boolean;
  status?: string | null;
  error?: string | null;
  /** When the transaction on offer was built (ms since epoch). */
  builtAt?: number | null;
  /** Build a new one, for when this one has been on the table too long. */
  onRestart?: () => void;
  /** A new one is being built right now. */
  restarting?: boolean;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const [waitingSince, setWaitingSince] = useState<number | null>(null);
  const [wasBusy, setWasBusy] = useState(busy);
  const now = useTicker(open);

  // Remember when the wallet was handed the transaction, to tell "still
  // working on it" from "never coming back". Adjusted as `busy` changes
  // rather than in an effect, so the sheet never renders once with the
  // previous payment's clock.
  if (wasBusy !== busy) {
    setWasBusy(busy);
    // The ticker's reading, not the clock's: reading the clock here would
    // make the render impure. It is at most a second behind, which no window
    // measured in tens of seconds can notice. A 0 means the first tick has
    // not landed yet, and the checks below treat that as "no time passed".
    setWaitingSince(busy ? now : null);
  }

  // Past the signing window the transaction is no longer worth offering:
  // signing it would fail, and the failure is a dead end. Only while idle -
  // once the wallet has it, the outcome is the wallet's to report.
  const expired = signingWindowClosed({ builtAt, now, busy, canRestart: Boolean(onRestart) });
  const walletStalled = walletStopped({ busy, waitingSince, now });
  const canPay = Boolean(simulation?.ran && simulation.ok && checks?.ok !== false) && !expired;

  return (
    <Sheet open={open} onClose={busy ? () => {} : onClose} title={title} dismissible={!busy}>
      <div className="flex items-center gap-3">{head}</div>
      <div className="mt-4">
        <Amount sen={amountSen} className="text-[52px]" />
      </div>
      {summary ? <div className="mt-2 text-[14px] text-sub">{summary}</div> : null}

      <dl className="glass-strong mt-4 rounded-[20px] px-4" style={{ background: "var(--glass-strong)", border: "1px solid var(--glass-border)" }}>
        {rows.map((r, i) => (
          <div key={r.label} className={cn("flex items-center justify-between gap-3 py-3 text-[14px]", i > 0 && "border-t border-line")}>
            <dt className="text-sub">{r.label}</dt>
            <dd className="text-right font-semibold">{r.value}</dd>
          </div>
        ))}
      </dl>

      {details?.length ? (
        <div className="mt-2">
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-between px-1 text-[14px] font-semibold text-sub"
            aria-expanded={showDetails}
            onClick={() => setShowDetails((s) => !s)}
          >
            Transaction details
            <motion.span animate={{ rotate: showDetails ? 180 : 0 }} transition={{ duration: 0.2, ease: EASE.signature }}>
              <CaretDown size={16} weight="bold" />
            </motion.span>
          </button>
          <AnimatePresence initial={false}>
            {showDetails ? (
              <motion.dl
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1, transition: { duration: 0.32, ease: EASE.signature } }}
                exit={{ height: 0, opacity: 0, transition: { duration: 0.2, ease: EASE.exit } }}
                className="overflow-hidden px-1"
              >
                {details.map((r) => (
                  <div key={r.label} className="flex items-start justify-between gap-4 py-1.5 text-[13px]">
                    <dt className="text-sub">{r.label}</dt>
                    <dd className="tabular max-w-[62%] break-all text-right">{r.value}</dd>
                  </div>
                ))}
              </motion.dl>
            ) : null}
          </AnimatePresence>
        </div>
      ) : null}

      {notice ? <div className="mt-3">{notice}</div> : null}

      {checks ? (
        <p
          className="mt-3 flex items-center gap-2 rounded-2xl px-3 py-2.5 text-[13px] font-semibold"
          style={{
            background: checks.ok ? "var(--chip-green-bg)" : "var(--chip-gold-bg)",
            color: checks.ok ? "var(--green-text)" : "var(--gold-text)",
          }}
        >
          {checks.ok ? <ShieldCheck size={18} weight="fill" /> : <WarningCircle size={18} weight="fill" />}
          {checks.text}
        </p>
      ) : null}

      {simulation?.ran && simulation.ok ? (
        <p className="mt-2 flex items-center gap-2 px-1 text-[13px] text-green">
          <CheckCircle size={16} weight="fill" /> {simulationNote ? `Test run passed: ${simulationNote}` : "Test run passed"}
        </p>
      ) : null}
      {simulation?.ran && !simulation.ok ? (
        <p role="alert" className="mt-2 flex items-center gap-2 px-1 text-[13px] font-semibold text-red">
          {/* describeError's messages carry no full stop - they are read
              mid-sentence elsewhere - so this line adds one. Without it the
              two sentences ran together: "The test run failed No money
              moved." */}
          <WarningCircle size={16} weight="fill" /> {sentence(simulation.error ?? "The test run failed")} No money moved.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 px-1 text-[13px] font-semibold text-red">
          {error}
        </p>
      ) : null}

      {expired ? (
        <p role="status" className="mt-2 px-1 text-[13px] text-sub">
          This has been open a while, so the price it quoted is out of date. Start again for the current one. Nothing has
          moved.
        </p>
      ) : null}
      {walletStalled ? (
        /* Careful here: the wallet can fail after sending, so this must not
           promise that nothing moved - only that leaving is allowed. */
        <p role="status" className="mt-2 px-1 text-[13px] text-sub">
          The wallet hasn&apos;t come back. Leaving won&apos;t undo a payment that did go through, so check Recent
          activity before paying again.
        </p>
      ) : null}

      <div className="mt-4">
        {canPay ? (
          <PillButton size="lg" onClick={onConfirm} disabled={busy} aria-busy={busy}>
            <SealCheck size={22} weight="bold" />
            {busy ? (status ?? "Confirming…") : confirmLabel}
          </PillButton>
        ) : null}
        {expired && onRestart ? (
          <PillButton size="lg" onClick={onRestart} disabled={restarting} aria-busy={restarting}>
            {restarting ? "Getting the price…" : "Start again"}
          </PillButton>
        ) : null}
        {canPay ? <p className="mt-2 text-center text-[13px] text-sub">Only you can approve this.</p> : null}
        <PillButton variant="ghost" className="mt-1 w-full" onClick={onClose} disabled={busy && !walletStalled}>
          {walletStalled ? "Leave this payment" : "Cancel"}
        </PillButton>
      </div>
    </Sheet>
  );
}
