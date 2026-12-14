"use client";

import { useState } from "react";
import { Sheet } from "@/components/glass/sheet";
import { CaretRight, ShieldCheck, Warning, XCircle } from "@/components/icons";
import { useJson } from "@/lib/client/hooks";
import { cn } from "@/lib/cn";

/**
 * What the checks say about a token, shown where someone is about to spend
 * money on it. The chip is the headline; the three lines that decided it sit
 * under it; everything else is a tap away.
 *
 * This never says "safe". It says what was checked and what was found, and
 * the footer says plainly that it cannot catch everything - because a chip
 * that promised safety would be the most dangerous thing on the screen.
 */

export type Verdict = "cant-use" | "careful" | "looks-ok";

export interface CheckLine {
  id: string;
  ok: boolean | null;
  text: string;
  weight: number;
}

export interface TokenCheckResponse {
  mint: string;
  name: string | null;
  symbol: string | null;
  verdict: Verdict;
  lines: CheckLine[];
  asOf: string;
  stale: boolean;
  error?: string;
}

const LOOK: Record<Verdict, { label: string; fg: string; bg: string; Icon: typeof ShieldCheck }> = {
  "cant-use": { label: "Can't use", fg: "var(--red-text)", bg: "var(--chip-red-bg)", Icon: XCircle },
  careful: { label: "Careful", fg: "var(--gold-text)", bg: "var(--chip-gold-bg)", Icon: Warning },
  "looks-ok": { label: "Looks OK", fg: "var(--green-text)", bg: "var(--chip-green-bg)", Icon: ShieldCheck },
};

/**
 * The checks for one token.
 *
 * A gate needs the verdict before it can decide whether to let a slide
 * happen, and the card needs it to draw itself, so both read it from here
 * rather than the card shouting it upwards mid-render. While it is loading,
 * and whenever it fails, the verdict is null - and a gate must treat null as
 * "not yet", because no answer is not an all-clear.
 */
export function useTokenCheck(mint: string | null) {
  const { data, error, loading } = useJson<TokenCheckResponse>(mint ? `/api/token-check?mint=${mint}` : null);
  const ok = data && !data.error ? data : null;
  return { check: ok, verdict: ok?.verdict ?? null, loading, error: error ?? data?.error ?? null };
}

const time = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-MY", { hour: "2-digit", minute: "2-digit", hour12: false });
};

function Mark({ ok }: { ok: boolean | null }) {
  const colour = ok === true ? "var(--green-text)" : ok === false ? "var(--red-text)" : "var(--text-sub)";
  return (
    <span
      aria-hidden="true"
      className="mt-[7px] grid h-[7px] w-[7px] shrink-0 place-items-center rounded-full"
      style={{ background: colour }}
    />
  );
}

/** The chip on its own, for a row in a list. */
export function TokenCheckChip({ verdict, className }: { verdict: Verdict; className?: string }) {
  const look = LOOK[verdict];
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-bold", className)}
      style={{ background: look.bg, color: look.fg }}
    >
      <look.Icon size={12} weight="fill" aria-hidden="true" />
      {look.label}
    </span>
  );
}

export function TokenCheckCard({
  mint,
  /** Shown when the mint is a devnet mirror and the real token was checked. */
  realSymbol,
}: {
  mint: string | null;
  realSymbol?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const { check: data, error, loading } = useTokenCheck(mint);

  if (!mint) return null;

  if (loading && !data) {
    return (
      <div className="h-[92px] animate-pulse rounded-3xl" style={{ background: "var(--well-strong)" }} aria-label="Running the checks" />
    );
  }

  if (error || !data) {
    return (
      <section className="rounded-3xl p-3.5 text-[13px] text-sub" style={{ background: "var(--surface)", boxShadow: "var(--shadow)" }}>
        We couldn&apos;t run the checks just now. {error ?? "Try again in a minute."}
      </section>
    );
  }

  const look = LOOK[data.verdict];
  const title = realSymbol ? `Checks for the real ${realSymbol} on Solana` : "Checks";
  const top = data.lines.slice(0, 3);

  return (
    <>
      <section
        aria-label={`${title}: ${look.label}`}
        className="flex flex-col gap-2 rounded-3xl p-3.5"
        style={{ background: "var(--surface)", boxShadow: "var(--shadow)" }}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="min-w-0 truncate text-[13px] font-semibold text-sub">{title}</h3>
          <TokenCheckChip verdict={data.verdict} />
        </div>

        <ul className="flex flex-col gap-1.5">
          {top.map((l) => (
            <li key={l.id} className="flex items-start gap-2 text-[13.5px] leading-snug">
              <Mark ok={l.ok} />
              <span>{l.text}</span>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={() => setOpen(true)}
          className="press -mb-1 flex min-h-11 items-center gap-0.5 text-[13px] font-semibold text-accent"
        >
          See all checks
          <CaretRight size={13} weight="bold" aria-hidden="true" />
        </button>
      </section>

      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <div className="flex flex-col gap-3 pb-2">
          <TokenCheckChip verdict={data.verdict} className="self-start" />
          <ul className="flex flex-col gap-2.5">
            {data.lines.map((l) => (
              <li key={l.id} className="flex items-start gap-2.5 text-[14.5px] leading-snug">
                <Mark ok={l.ok} />
                <span>{l.text}</span>
              </li>
            ))}
          </ul>
          <p className="text-[12px] leading-relaxed text-sub">
            Checks can&apos;t catch every scam. This isn&apos;t financial advice. Data by CoinGecko
            {data.asOf ? ` · ${time(data.asOf)}` : null}
            {data.stale ? " (last good data)" : null}
          </p>
        </div>
      </Sheet>
    </>
  );
}
