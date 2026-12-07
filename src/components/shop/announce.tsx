"use client";

import { AnimatePresence, motion } from "motion/react";
import { CheckCircle, SpeakerHigh } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { Switch } from "@/components/me/switch";
import { RECEIVED, type AnnounceLang } from "@/lib/announce";
import { formatRinggit } from "@/lib/money";
import { tableLabel } from "@/lib/orders/pay";
import { EASE } from "@/lib/motion";
import { cn } from "@/lib/cn";
import type { useAnnouncer } from "@/lib/client/announcer";

export interface PaidNotice {
  id: number;
  orders: { orderSeq: number; table: string; totalSen: number }[];
}

/** The banner that drops in when a payment lands, sound or not. */
export function PaymentNotice({ notice, lang }: { notice: PaidNotice | null; lang: AnnounceLang }) {
  const total = notice?.orders.reduce((a, o) => a + o.totalSen, 0) ?? 0;
  const one = notice?.orders.length === 1 ? notice.orders[0] : null;
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(12px+env(safe-area-inset-top))] z-50 flex justify-center px-4">
      <AnimatePresence>
        {notice ? (
          <motion.div
            key={notice.id}
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.32, ease: EASE.enter } }}
            exit={{ opacity: 0, y: -8, transition: { duration: 0.2, ease: EASE.exit } }}
            className="glass glass-strong flex w-full max-w-[358px] items-center gap-3 p-3"
            style={{ borderColor: "var(--green-text)" }}
          >
            <Orb tone="green" size="md">
              <CheckCircle size={22} weight="fill" />
            </Orb>
            <div className="min-w-0 flex-1">
              <p className="text-[18px] font-bold leading-tight">
                {RECEIVED[lang]} <span className="tabular">{formatRinggit(total)}</span>
              </p>
              <p className="truncate text-[13px] text-sub">
                {one ? `${tableLabel(one.table)} · #${String(one.orderSeq).padStart(4, "0")}` : `${notice.orders.length} payments`}
              </p>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** A green glow over the takings card for each new payment. */
export function PaidFlash({ id }: { id: number | null }) {
  return (
    <AnimatePresence>
      {id !== null ? (
        <motion.span
          key={id}
          aria-hidden="true"
          data-testid="paid-flash"
          className="pointer-events-none absolute inset-0"
          style={{ borderRadius: "inherit", background: "var(--chip-green-bg)", boxShadow: "inset 0 0 0 2px var(--green-text)" }}
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 0], transition: { duration: 1.4, times: [0, 0.15, 1], ease: "easeOut" } }}
          exit={{ opacity: 0 }}
        />
      ) : null}
    </AnimatePresence>
  );
}

const LANGS: { lang: AnnounceLang; label: string }[] = [
  { lang: "ms", label: "Bahasa Melayu" },
  { lang: "en", label: "English" },
];

/** "Read payments aloud": the switch, the language and what to expect. */
export function AnnounceCard({ a }: { a: ReturnType<typeof useAnnouncer> }) {
  const { settings } = a;
  return (
    <GlassCard className="p-4">
      <div className="flex items-center gap-3">
        <Orb tone="green" size="md">
          <SpeakerHigh size={20} weight="fill" />
        </Orb>
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-bold">Read payments aloud</p>
          <p className="text-[13px] text-sub">
            {a.canSpeak ? `A chime, then “${RECEIVED[settings.lang]} RM 12.50”` : "This browser can't read aloud, so you'll hear a chime"}
          </p>
        </div>
        <Switch checked={settings.on} onChange={a.setOn} label="Read payments aloud" />
      </div>

      {settings.on ? (
        <div className="mt-3 flex flex-col gap-3">
          {!a.armed ? (
            <button type="button" data-announce-start onClick={a.unlock} className="btn-primary press min-h-11 rounded-full px-4 text-[15px] font-semibold">
              Tap to start the sound
            </button>
          ) : null}
          {a.canSpeak ? (
            <div role="radiogroup" aria-label="Language" className="flex gap-2">
              {LANGS.map((l) => (
                <button
                  key={l.lang}
                  type="button"
                  role="radio"
                  aria-checked={settings.lang === l.lang}
                  onClick={() => a.setLang(l.lang)}
                  className={cn(
                    "press min-h-11 flex-1 rounded-full border px-3 text-[14px] font-semibold",
                    settings.lang === l.lang ? "btn-primary border-transparent" : "btn-secondary",
                  )}
                >
                  {l.label}
                </button>
              ))}
            </div>
          ) : null}
          {a.canSpeak && settings.lang === "ms" && a.spokenLang === "en" ? (
            <p className="text-[13px] text-sub">This phone has no Malay voice, so it reads in English.</p>
          ) : null}
          {a.canSpeak && a.armed ? (
            <button type="button" onClick={a.sample} className="btn-secondary press min-h-11 rounded-full px-4 text-[14px] font-semibold">
              Hear a sample
            </button>
          ) : null}
          <p className="text-[12px] text-sub">
            {a.canKeepAwake
              ? "Keeps the screen on while sound is on. Leave this page open: a locked phone or another app stays quiet."
              : "Leave this page open with the screen on: a locked phone or another app stays quiet."}
          </p>
        </div>
      ) : null}
    </GlassCard>
  );
}
