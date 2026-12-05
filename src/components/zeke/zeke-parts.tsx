"use client";

import { useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CheckCircle, FileText, Microphone, Paperclip, PencilSimpleLine, ShieldWarning, Sparkle, XCircle } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { formatRinggit } from "@/lib/money";
import { HANDLE_RE } from "@/lib/handles";
import { EASE } from "@/lib/motion";
import { msUntilExpiry, type ZekeDraft } from "@/lib/zeke/draft";
import { starterExamples, type Lang } from "@/lib/zeke/copy";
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
  onType,
  onSay,
  onUpload,
}: {
  caps: ClientCaps;
  /** A saved contact's handle for the examples, when there is one. */
  name?: string;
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

const STATUS_LABEL: Record<ZekeDraft["status"], string> = {
  draft: "Ready for you to approve",
  approved: "Approved and sent",
  expired: "Expired",
  rejected: "Cancelled",
};

/** Calls `onExpire` once when an open draft's 10-minute window ends. */
function useExpiryTimer(status: ZekeDraft["status"], expiresAt: string, onExpire: () => void) {
  const expire = useRef(onExpire);
  useEffect(() => {
    expire.current = onExpire;
  }, [onExpire]);
  useEffect(() => {
    if (status !== "draft") return;
    const t = window.setTimeout(() => expire.current(), msUntilExpiry({ expiresAt }));
    return () => window.clearTimeout(t);
  }, [status, expiresAt]);
}

export function DraftCard({
  draft,
  busy,
  onReview,
  onEdit,
  onCancel,
  onExpire,
}: {
  draft: ZekeDraft;
  busy: boolean;
  onReview: () => void;
  onEdit: () => void;
  onCancel: () => void;
  /** The card's window ended while it was open: mark it expired. */
  onExpire: () => void;
}) {
  const reduce = useReducedMotion();
  const open = draft.status === "draft";
  useExpiryTimer(draft.status, draft.expiresAt, onExpire);
  const link = "press inline-flex min-h-11 items-center px-4 text-[15px] font-semibold underline-offset-4 hover:underline disabled:opacity-45";
  return (
    <GlassCard rise={false} className="p-4" aria-label={`Draft: ${formatRinggit(BigInt(draft.amountSen))} to @${draft.to.handle}`}>
      <motion.p
        key={draft.status}
        role={draft.status === "expired" ? "status" : undefined}
        className="text-[13px] font-bold"
        style={{ color: draft.status === "expired" ? "var(--gold-text)" : "var(--violet-text)" }}
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.18, ease: EASE.signature }}
      >
        {STATUS_LABEL[draft.status]}
      </motion.p>
      <div className="mt-2 flex items-center gap-3">
        <Avatar handle={draft.to.handle} />
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-bold">{displayName(draft.to.handle)}</span>
          <span className="block truncate text-[13px] text-sub">
            @{draft.to.handle} · {draft.saved ? "saved recipient" : "new to you"}
          </span>
        </span>
        <span className="tabular text-[20px] font-semibold">{formatRinggit(BigInt(draft.amountSen))}</span>
      </div>
      {draft.note ? <p className="mt-2 text-[14px] text-sub">“for {draft.note}”</p> : null}
      <p className="mt-2 text-[13px] text-sub">
        {draft.status === "expired"
          ? "Nothing moved. Ask Zeke again for a fresh draft."
          : `Free between Splash users · nothing moves until you approve${open ? ` · expires ${timeOf(draft.expiresAt)}` : ""}`}
      </p>
      {!draft.saved && open ? (
        <p className="mt-2 rounded-2xl px-3 py-2 text-[13px] font-semibold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
          First time paying @{draft.to.handle}: you&apos;ll check their wallet before you approve.
        </p>
      ) : null}
      {open ? (
        <div className="mt-3 flex flex-col">
          <PillButton className="w-full" onClick={onReview} disabled={busy}>
            {busy ? "Preparing…" : "Review and approve"}
          </PillButton>
          <div className="mt-1 flex items-center justify-center gap-2">
            <button type="button" onClick={onEdit} disabled={busy} className={cn(link, "text-teal")}>
              Edit
            </button>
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
