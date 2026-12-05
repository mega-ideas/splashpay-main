"use client";

import { useState } from "react";
import { CheckCircle, FileText, Microphone, ShieldWarning, Sparkle, XCircle } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { formatRinggit } from "@/lib/money";
import type { ZekeDraft } from "@/lib/zeke/draft";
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

export function DraftCard({
  draft,
  busy,
  onReview,
  onEdit,
  onCancel,
}: {
  draft: ZekeDraft;
  busy: boolean;
  onReview: () => void;
  onEdit: () => void;
  onCancel: () => void;
}) {
  const open = draft.status === "draft";
  return (
    <GlassCard rise={false} className="p-4" aria-label={`Draft: ${formatRinggit(BigInt(draft.amountSen))} to @${draft.to.handle}`}>
      <p className="text-[13px] font-bold" style={{ color: "var(--violet-text)" }}>
        {open ? "Ready for you to approve" : draft.status === "approved" ? "Approved and sent" : draft.status === "expired" ? "Expired" : "Cancelled"}
      </p>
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
        Free between Splash users · nothing moves until you approve{open ? ` · expires ${timeOf(draft.expiresAt)}` : ""}
      </p>
      {!draft.saved && open ? (
        <p className="mt-2 rounded-2xl px-3 py-2 text-[13px] font-semibold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
          First time paying @{draft.to.handle}: you&apos;ll check their wallet before you approve.
        </p>
      ) : null}
      {open ? (
        <div className="mt-3 grid grid-cols-[auto_1fr] gap-2">
          <PillButton variant="secondary" onClick={onEdit} disabled={busy}>
            Edit
          </PillButton>
          <PillButton onClick={onReview} disabled={busy}>
            {busy ? "Preparing…" : "Review and approve"}
          </PillButton>
          <PillButton variant="ghost" className="col-span-2" onClick={onCancel} disabled={busy}>
            Cancel draft
          </PillButton>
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

/** What Zeke read from a bill. The person picks a saved person and an amount. */
export function ReadCard({ read, busy, onDraft }: { read: ReadResult; busy: boolean; onDraft: (handle: string, sen: string) => void }) {
  const [person, setPerson] = useState<string | null>(null);
  const [sen, setSen] = useState<string | null>(null);
  const pickable = read.people.filter((p) => p.handle);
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
      {read.people.length && !pickable.length ? (
        <p className="mt-2 text-[13px] text-sub">From a photo, Zeke only pays people you&apos;ve sent to before. Type their @handle to pay someone new.</p>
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

      <PillButton className="mt-3 w-full" disabled={!person || !sen || busy} onClick={() => person && sen && onDraft(person, sen)}>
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
