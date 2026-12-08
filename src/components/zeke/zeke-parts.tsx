"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ChartBar,
  CheckCircle,
  FileText,
  Microphone,
  Paperclip,
  PencilSimpleLine,
  PiggyBank,
  ShieldCheck,
  ShieldWarning,
  Sparkle,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { formatRinggit, formatUnits } from "@/lib/money";
import { HANDLE_RE } from "@/lib/handles";
import { EASE } from "@/lib/motion";
import { publicConfig, solscanTx } from "@/lib/config";
import { SENDING_STALE_MS, draftPhase, msUntilExpiry, sendingIsStale, type DraftPhase, type ZekeDraft } from "@/lib/zeke/draft";
import { starterExamples, zekeText, type Lang } from "@/lib/zeke/copy";
import type { WeekSpending } from "@/lib/zeke/insights";
import type { ClientCaps } from "@/components/zeke/zeke-client";
import { cn } from "@/lib/cn";

const TONES: OrbTone[] = ["pink", "blue", "green", "gold", "violet", "teal"];
function toneFor(handle: string): OrbTone {
  let h = 0;
  for (const c of handle) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length]!;
}

export function Avatar({ handle, size = "md" }: { handle: string; size?: "sm" | "md" | "lg" }) {
  return (
    <Orb tone={toneFor(handle)} size={size}>
      <span className="text-[15px] font-bold">{handle.slice(0, 1).toUpperCase()}</span>
    </Orb>
  );
}

export const displayName = (handle: string) => handle.charAt(0).toUpperCase() + handle.slice(1);

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit" });

/** New messages fade and rise in over 180 ms; nothing moves under reduced motion. */
export function MessageIn({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div data-message="" initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: EASE.enter }}>
      {children}
    </motion.div>
  );
}

const LANG_TAG: Record<Lang, string> = { en: "EN", ms: "BM" };

/**
 * First run: the ways to ask Zeke, each with an English and a Malay example.
 * Say and Upload only show when this server has them set up.
 */
export function StarterCards({
  caps,
  name,
  suggestion,
  onType,
  onSay,
  onUpload,
}: {
  caps: ClientCaps;
  /** A saved contact's handle for the examples, when there is one. */
  name?: string;
  /** From the screen whose Zeke button opened this: tapping it only fills the box. */
  suggestion?: string;
  onType: (example: string) => void;
  onSay: () => void;
  onUpload: () => void;
}) {
  const ex = starterExamples(name);
  const cards = [
    { key: "type", Icon: PencilSimpleLine, title: "Type", sub: "Who and how much", examples: ex.type, quote: false, run: onType },
    ...(caps.voice === "ready" ? [{ key: "say", Icon: Microphone, title: "Say", sub: "Tap the mic and talk", examples: ex.say, quote: true, run: () => onSay() }] : []),
    ...(caps.upload === "ready" ? [{ key: "upload", Icon: Paperclip, title: "Upload", sub: "Zeke reads names and amounts", examples: ex.upload, quote: false, run: () => onUpload() }] : []),
  ];
  return (
    <>
      {suggestion ? (
        <button
          type="button"
          onClick={() => onType(suggestion)}
          className="press glass mb-2 flex min-h-11 w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[14.5px] font-medium"
          aria-label={`Suggestion: ${suggestion}`}
        >
          <Sparkle size={18} weight="fill" className="shrink-0 text-accent" aria-hidden="true" />
          <span>{suggestion}</span>
        </button>
      ) : null}
      <ul className="flex flex-col gap-2" aria-label="Ways to ask Zeke">
        {cards.map(({ key, Icon, title, sub, examples, quote, run }) => (
          <li key={key} className="glass p-3.5">
            <div className="flex items-center gap-3">
              <Orb tone="violet" size="sm">
                <Icon size={16} weight="fill" />
              </Orb>
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold">{title}</span>
                <span className="block text-[13px] text-sub">{sub}</span>
              </span>
            </div>
            <div className="mt-2.5 flex flex-col gap-2">
              {(["en", "ms"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  lang={l}
                  onClick={() => run(examples[l])}
                  className="press btn-secondary flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2 text-left text-[14px] font-semibold"
                >
                  <span>{quote ? `“${examples[l]}”` : examples[l]}</span>
                  <span className="shrink-0 text-[11px] font-bold tracking-wide text-sub" aria-hidden="true">
                    {LANG_TAG[l]}
                  </span>
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Zeke's own words: left-aligned, plain. */
export function ZekeBubble({ children, tone = "plain" }: { children: React.ReactNode; tone?: "plain" | "error" }) {
  return (
    <div className="flex items-start gap-2">
      <Orb tone="violet" size="sm">
        <Sparkle size={16} weight="fill" />
      </Orb>
      <p
        className={cn("glass max-w-[85%] px-3.5 py-2.5 text-[15px] leading-snug", tone === "error" && "font-semibold text-red")}
        style={{ borderRadius: "6px 18px 18px 18px" }}
      >
        {children}
      </p>
    </div>
  );
}

/** What the person said, typed or uploaded: right-aligned. */
export function MyBubble({ text, via, seconds }: { text: string; via: "typed" | "voice" | "upload"; seconds?: number }) {
  return (
    <div className="flex flex-col items-end gap-1">
      {via !== "typed" ? (
        <span className="flex items-center gap-1 text-[12px] font-semibold text-sub">
          {via === "voice" ? <Microphone size={14} weight="fill" /> : <FileText size={14} weight="fill" />}
          {via === "voice" ? `Voice · 0:${String(seconds ?? 0).padStart(2, "0")}` : "Upload"}
        </span>
      ) : null}
      <p className="btn-primary max-w-[85%] px-3.5 py-2.5 text-[15px] leading-snug" style={{ borderRadius: "18px 6px 18px 18px" }}>
        {via === "voice" ? `“${text}”` : text}
      </p>
    </div>
  );
}

export function RefusalCard({ reason, injection }: { reason: string; injection: boolean }) {
  return (
    <GlassCard rise={false} role="status" className="flex items-start gap-3 p-4">
      <Orb tone={injection ? "red" : "gold"} size="md">
        {injection ? <ShieldWarning size={22} weight="fill" /> : <XCircle size={22} weight="fill" />}
      </Orb>
      <div className="min-w-0">
        <p className={cn("text-[15px] font-bold", injection ? "text-red" : "text-ink")}>{injection ? "Refused: no draft made" : "No draft yet"}</p>
        <p className="mt-0.5 text-[14px] text-sub">{reason}</p>
      </div>
    </GlassCard>
  );
}

/** Calls `onExpire` once when an open draft's 10-minute window ends. */
function useExpiryTimer(open: boolean, expiresAt: string, onExpire: () => void) {
  const expire = useRef(onExpire);
  useEffect(() => {
    expire.current = onExpire;
  }, [onExpire]);
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => expire.current(), msUntilExpiry({ expiresAt }));
    return () => window.clearTimeout(t);
  }, [open, expiresAt]);
}

/** Re-render once when a signed draft has waited long enough to call it stale. */
function useStaleAt(sending: ZekeDraft["sending"], active: boolean): boolean {
  const [, bump] = useState(0);
  const stale = active && sendingIsStale({ sending });
  useEffect(() => {
    if (!active || stale || !sending) return;
    const wait = Math.max(0, Date.parse(sending.at) + SENDING_STALE_MS - Date.now());
    const t = window.setTimeout(() => bump((n) => n + 1), Math.min(wait + 50, 2 ** 31 - 1));
    return () => window.clearTimeout(t);
  }, [active, stale, sending]);
  return stale;
}

const PHASE_KEY = { open: "phaseOpen", sending: "phaseSending", paid: "phasePaid", cancelled: "phaseCancelled", expired: "phaseExpired" } as const;

const PHASE_COLOR: Record<DraftPhase, string> = {
  open: "var(--violet-text)",
  sending: "var(--teal-text)",
  paid: "var(--green-text)",
  cancelled: "var(--text-sub)",
  expired: "var(--gold-text)",
};

export const receiptHref = (txSig: string) => `/receipt/send/tx_${txSig}`;

const textLink = "press inline-flex min-h-11 items-center text-[14px] font-semibold text-teal underline-offset-4 hover:underline";

export function DraftCard({
  draft,
  lang,
  capSen,
  pay,
  decimalsOf,
  busy,
  onReview,
  editHref,
  onCancel,
  onExpire,
}: {
  draft: ZekeDraft;
  lang: Lang;
  /** Zeke's limit (zekeCapSen), for "Within your RM 200 daily limit". */
  capSen: string;
  /** The token it would pay in and whether the balance is too low; null while balances load. */
  pay: { symbol: string; low: boolean } | null;
  decimalsOf: (symbol: string) => number;
  busy: boolean;
  onReview: () => void;
  editHref: string;
  onCancel: () => void;
  /** The card's window ended while it was open: mark it expired. */
  onExpire: () => void;
}) {
  const reduce = useReducedMotion();
  const say = zekeText(lang);
  const phase = draftPhase(draft);
  const open = phase === "open";
  useExpiryTimer(open, draft.expiresAt, onExpire);
  const stale = useStaleAt(draft.sending ?? null, phase === "sending");
  const amount = formatRinggit(BigInt(draft.amountSen));
  const paidWith = draft.sending ? `${formatUnits(BigInt(draft.sending.amountBase), decimalsOf(draft.sending.symbol), 2)} ${draft.sending.symbol}` : null;
  const link = "press inline-flex min-h-11 items-center px-4 text-[15px] font-semibold underline-offset-4 hover:underline disabled:opacity-45";
  return (
    <GlassCard rise={false} className="p-4" aria-label={`Draft: ${amount} to @${draft.to.handle}`} data-phase={phase}>
      <motion.p
        key={phase}
        role={phase === "open" ? undefined : "status"}
        className="flex items-center gap-1.5 text-[13px] font-bold"
        style={{ color: PHASE_COLOR[phase] }}
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.18, ease: EASE.signature }}
      >
        {phase === "paid" ? <CheckCircle size={16} weight="fill" aria-hidden="true" /> : null}
        {phase === "sending" ? <span className="dot-breathe h-2 w-2 rounded-full" style={{ background: "var(--teal-text)" }} aria-hidden="true" /> : null}
        {say[PHASE_KEY[phase]]}
      </motion.p>
      <div className="mt-2 flex items-center gap-3">
        <Avatar handle={draft.to.handle} />
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-bold">{displayName(draft.to.handle)}</span>
          <span className="block truncate text-[13px] text-sub">
            @{draft.to.handle} · {draft.saved ? "saved recipient" : "new to you"}
          </span>
        </span>
        <span className="tabular text-[20px] font-semibold">{amount}</span>
      </div>
      {draft.note ? <p className="mt-2 text-[14px] text-sub">“for {draft.note}”</p> : null}

      {open ? (
        <>
          <p className="mt-2 text-[13px] text-sub">
            {[pay ? say.paysIn(pay.symbol) : null, publicConfig.feesSponsored ? say.free : null, say.expires(timeOf(draft.expiresAt))].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-[13px] text-sub">
            <ShieldCheck size={15} weight="fill" className="shrink-0" style={{ color: "var(--green-text)" }} aria-hidden="true" />
            {say.withinLimit(formatRinggit(BigInt(capSen)))}
          </p>
        </>
      ) : null}
      {phase === "expired" ? <p className="mt-2 text-[13px] text-sub">Nothing moved. Ask Zeke again for a fresh draft.</p> : null}
      {phase === "cancelled" ? <p className="mt-2 text-[13px] text-sub">Nothing moved.</p> : null}
      {phase === "paid" ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 text-[13px] text-sub">
          <span>{paidWith ? `${say.phasePaid} · ${paidWith}` : say.phasePaid}</span>
          {draft.txSig ? (
            <Link href={receiptHref(draft.txSig)} className={textLink}>
              {say.seeReceipt}
            </Link>
          ) : null}
        </p>
      ) : null}
      {phase === "sending" && draft.txSig ? (
        <div className="mt-2 text-[13px]">
          <p className="text-sub">{stale ? say.sendingStale : say.sendingNote}</p>
          <div className="flex items-center gap-4">
            <a href={solscanTx(draft.txSig)} target="_blank" rel="noreferrer" className={textLink}>
              {say.viewSolscan}
            </a>
            {stale ? (
              <button type="button" onClick={onCancel} className={cn(textLink, "text-sub")}>
                Cancel draft
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {!draft.saved && open ? (
        <p className="mt-2 rounded-2xl px-3 py-2 text-[13px] font-semibold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
          First time paying @{draft.to.handle}: you&apos;ll check their wallet before you approve.
        </p>
      ) : null}
      {open && pay?.low ? (
        <p role="status" className="mt-2 flex items-center justify-between gap-3 rounded-2xl px-3 py-1 text-[13px] font-semibold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
          <span className="flex items-center gap-1.5">
            <WarningCircle size={16} weight="fill" className="shrink-0" aria-hidden="true" />
            {say.lowBalance(amount)}
          </span>
          <Link href="/add" className="press inline-flex min-h-11 shrink-0 items-center font-bold underline underline-offset-4">
            {say.addMoney}
          </Link>
        </p>
      ) : null}
      {open ? (
        <div className="mt-3 flex flex-col">
          <PillButton className="w-full" onClick={onReview} disabled={busy}>
            {busy ? "Preparing…" : "Review and approve"}
          </PillButton>
          <div className="mt-1 flex items-center justify-center gap-2">
            <Link href={editHref} aria-disabled={busy} className={cn(link, "text-teal", busy && "pointer-events-none opacity-45")}>
              Edit
            </Link>
            <span aria-hidden="true" className="text-sub">
              ·
            </span>
            <button type="button" onClick={onCancel} disabled={busy} className={cn(link, "text-sub")}>
              Cancel draft
            </button>
          </div>
        </div>
      ) : null}
    </GlassCard>
  );
}

/** Zeke's result after a draft closes: paid (with the receipt), cancelled, expired or failed. */
export function ResultBubble({ text, receipt, solscan, tone, lang }: { text: string; receipt?: string | null; solscan?: string | null; tone: "paid" | "closed" | "failed"; lang: Lang }) {
  const say = zekeText(lang);
  return (
    <div className="flex items-start gap-2">
      <Orb tone={tone === "paid" ? "green" : tone === "failed" ? "red" : "violet"} size="sm">
        {tone === "paid" ? <CheckCircle size={16} weight="fill" /> : tone === "failed" ? <WarningCircle size={16} weight="fill" /> : <Sparkle size={16} weight="fill" />}
      </Orb>
      <div className="glass max-w-[85%] px-3.5 py-2.5" style={{ borderRadius: "6px 18px 18px 18px" }} role="status">
        <p className={cn("text-[15px] leading-snug", tone === "paid" && "font-semibold")}>{text}</p>
        {receipt || solscan ? (
          <p className="flex gap-4">
            {receipt ? (
              <Link href={receipt} className={textLink}>
                {say.seeReceipt}
              </Link>
            ) : null}
            {solscan ? (
              <a href={solscan} target="_blank" rel="noreferrer" className={textLink}>
                {say.viewSolscan}
              </a>
            ) : null}
          </p>
        ) : null}
      </div>
    </div>
  );
}

const dayOf = (iso: string, lang: Lang) => new Date(iso).toLocaleDateString(lang === "ms" ? "ms-MY" : "en-MY", { weekday: "short", day: "numeric", month: "short" });

/** "Spending this week": a read-only answer from the activity feed, not a draft. */
export function SpendingAnswer({ data, lang }: { data: WeekSpending; lang: Lang }) {
  const say = zekeText(lang);
  return (
    <div className="flex items-start gap-2">
      <Orb tone="violet" size="sm">
        <ChartBar size={16} weight="fill" />
      </Orb>
      <div className="glass max-w-[85%] px-3.5 py-2.5" style={{ borderRadius: "6px 18px 18px 18px" }} lang={lang}>
        {data.top.length === 0 ? (
          <p className="text-[15px] leading-snug">{say.spendingNone}</p>
        ) : (
          <>
            <p className="text-[15px] leading-snug">{say.spendingTotal(formatRinggit(data.totalSen), formatRinggit(data.sentSen), formatRinggit(data.paidSen))}</p>
            <p className="mt-2 text-[12px] font-bold uppercase tracking-wide text-sub">{say.spendingTop}</p>
            <ul className="mt-1 flex flex-col">
              {data.top.map((r, i) => (
                <li key={`${r.at}-${i}`} className={cn("flex items-center justify-between gap-3 py-1.5 text-[14px]", i > 0 && "border-t border-line")}>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{r.who}</span>
                    <span className="block text-[12px] text-sub">{dayOf(r.at, lang)}</span>
                  </span>
                  <span className="tabular shrink-0 font-semibold">{formatRinggit(r.sen)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="mt-2 text-[12px] text-sub">{say.spendingPartial}</p>
      </div>
    </div>
  );
}

/** Idle USDC: move it to Jupiter Lend (Grow), with the live rate. Shown only when there's USDC and Earn is on. */
export function EarnSuggestion({ usdc, rate, lang }: { usdc: string; rate: string | null; lang: Lang }) {
  const say = zekeText(lang);
  return (
    <GlassCard rise={false} className="p-4" aria-label={say.earnTitle}>
      <div className="flex items-start gap-3">
        <Orb tone="green" size="md">
          <PiggyBank size={22} weight="fill" />
        </Orb>
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold">{say.earnTitle}</span>
          <span className="block text-[13px] text-sub">{say.earnBody(usdc, rate)}</span>
        </span>
      </div>
      <div className="mt-3 grid grid-cols-[1.2fr_1fr] gap-2">
        <PillLink href="/grow?deposit=all">{say.earnMove}</PillLink>
        <PillLink href="/grow/explore" variant="secondary">
          {say.earnCompare}
        </PillLink>
      </div>
    </GlassCard>
  );
}

export interface ReadResult {
  people: Array<{ name: string; handle: string | null }>;
  amounts: Array<{ sen: string; label: string }>;
  dates: string[];
  addresses: string[];
}

/**
 * What Zeke read from a bill. The person picks a saved person and an amount.
 * When nobody on the bill is saved, they type the @handle themselves: that
 * goes through the typed rules (a new @handle is first-time, checked before
 * anything moves), so text on the bill still can't pick a recipient.
 */
export function ReadCard({
  read,
  busy,
  onDraft,
  onTyped,
}: {
  read: ReadResult;
  busy: boolean;
  onDraft: (handle: string, sen: string) => void;
  onTyped: (handle: string, sen: string) => void;
}) {
  const [person, setPerson] = useState<string | null>(null);
  const [sen, setSen] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const handleId = useId();
  const pickable = read.people.filter((p) => p.handle);
  const typing = pickable.length === 0;
  const who = typing ? (HANDLE_RE.test(typed) ? typed : null) : person;
  const chip = (active: boolean) => cn("min-h-11 rounded-full px-3.5 text-[14px] font-semibold", active ? "btn-primary" : "btn-secondary");

  return (
    <GlassCard rise={false} className="p-4">
      <p className="text-[13px] font-bold" style={{ color: "var(--violet-text)" }}>
        Zeke read this. Pick who and how much.
      </p>

      <p className="mt-3 text-[13px] font-semibold text-sub">Who</p>
      {read.people.length ? (
        <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Who to pay">
          {read.people.map((p) =>
            p.handle ? (
              <button key={p.name} type="button" role="radio" aria-checked={person === p.handle} className={chip(person === p.handle)} onClick={() => setPerson(p.handle)}>
                @{p.handle}
                <span className="ml-1 font-normal opacity-70">· {p.name}</span>
              </button>
            ) : (
              <span key={p.name} className="inline-flex min-h-11 items-center rounded-full border border-dashed border-line px-3.5 text-[14px] text-sub">
                {p.name} · not saved
              </span>
            ),
          )}
        </div>
      ) : (
        <p className="mt-1 text-[14px] text-sub">No names found.</p>
      )}
      {typing ? (
        <>
          <p className="mt-2 text-[13px] text-sub">
            From a photo, Zeke only pays people you&apos;ve sent to before. Type their @handle to pay someone new; you&apos;ll check their wallet first.
          </p>
          <label htmlFor={handleId} className="mt-3 block text-[13px] font-semibold text-sub">
            Type their @handle
          </label>
          <div className="glass mt-1.5 flex items-center gap-1 px-3.5" style={{ borderRadius: 999 }}>
            <span className="text-[16px] text-sub" aria-hidden="true">
              @
            </span>
            <input
              id={handleId}
              value={typed}
              onChange={(e) => setTyped(e.target.value.trim().replace(/^@/, "").toLowerCase().slice(0, 20))}
              placeholder="handle"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              className="min-h-11 min-w-0 flex-1 bg-transparent text-[16px] outline-none"
            />
          </div>
        </>
      ) : null}

      <p className="mt-3 text-[13px] font-semibold text-sub">How much</p>
      {read.amounts.length ? (
        <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Amount">
          {read.amounts.map((a) => (
            <button key={a.sen} type="button" role="radio" aria-checked={sen === a.sen} className={chip(sen === a.sen)} onClick={() => setSen(a.sen)}>
              {formatRinggit(BigInt(a.sen))}
              <span className="ml-1 font-normal opacity-70">· {a.label}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="mt-1 text-[14px] text-sub">No ringgit amounts found.</p>
      )}

      {read.dates.length || read.addresses.length ? (
        <dl className="mt-3 flex flex-col gap-1 text-[13px]">
          {read.dates.length ? (
            <div className="flex gap-2">
              <dt className="text-sub">Dates</dt>
              <dd>{read.dates.join(", ")}</dd>
            </div>
          ) : null}
          {read.addresses.length ? (
            <div className="flex gap-2">
              <dt className="shrink-0 text-sub">Addresses</dt>
              <dd className="min-w-0 break-words">
                {read.addresses.join("; ")} <span className="text-sub">(shown only; Zeke never pays an address from a photo)</span>
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      <PillButton className="mt-3 w-full" disabled={!who || !sen || busy} onClick={() => who && sen && (typing ? onTyped(who, sen) : onDraft(who, sen))}>
        {busy ? "Drafting…" : "Draft payment"}
      </PillButton>
    </GlassCard>
  );
}

export function ApprovedNote() {
  return (
    <p className="flex items-center gap-1.5 text-[13px] text-green">
      <CheckCircle size={16} weight="fill" /> Drafted by Zeke · approved by you
    </p>
  );
}
