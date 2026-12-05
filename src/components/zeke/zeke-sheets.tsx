"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Camera, FilePdf, Images, Info, Microphone, Paperclip, ShieldCheck, Stop, Translate, Wallet, X } from "@phosphor-icons/react";
import { Sheet } from "@/components/glass/sheet";
import { Orb } from "@/components/glass/orb";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { pickRecorderType, type ClientCaps } from "@/components/zeke/zeke-client";
import { cn } from "@/lib/cn";

export const MAX_RECORDING_S = 30;

type RecState = "idle" | "starting" | "recording";

/** MediaRecorder wrapped for one short request. Start it from a tap. */
export function useRecorder(onDone: (audio: Blob, seconds: number) => void) {
  const [state, setState] = useState<RecState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | null>(null);
  const cancelled = useRef(false);
  const done = useRef(onDone);

  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  const release = useCallback(() => {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  useEffect(() => () => {
    cancelled.current = true;
    if (recorder.current?.state === "recording") recorder.current.stop();
    release();
  }, [release]);

  const start = useCallback(async () => {
    if (recorder.current?.state === "recording") return;
    setError(null);
    setSeconds(0);
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("This browser can't record audio. Type your request instead.");
      return;
    }
    setState("starting");
    let media: MediaStream;
    try {
      media = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setState("idle");
      setError("Zeke needs the microphone. Allow it in your browser settings, or type instead.");
      return;
    }
    stream.current = media;
    cancelled.current = false;
    const mimeType = pickRecorderType();
    const rec = new MediaRecorder(media, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    const startedAt = Date.now();
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    rec.onstop = () => {
      release();
      setState("idle");
      const secs = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      if (!cancelled.current) done.current(new Blob(chunks, { type: rec.mimeType || mimeType || "audio/webm" }), secs);
    };
    recorder.current = rec;
    rec.start();
    setState("recording");
    timer.current = window.setInterval(() => {
      const s = Math.round((Date.now() - startedAt) / 1000);
      setSeconds(s);
      if (s >= MAX_RECORDING_S && rec.state === "recording") rec.stop();
    }, 250);
  }, [release]);

  const stop = useCallback(() => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  const cancel = useCallback(() => {
    cancelled.current = true;
    if (recorder.current?.state === "recording") recorder.current.stop();
    else release();
    setState("idle");
  }, [release]);

  return { state, seconds, error, start, stop, cancel };
}

const clock = (s: number) => `0:${String(Math.min(s, 59)).padStart(2, "0")}`;

function NotAvailable({ what }: { what: string }) {
  return (
    <div role="note" className="glass-strong flex flex-col gap-2 rounded-[20px] border border-line p-4">
      <span className="self-start rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
        Not available right now
      </span>
      <p className="text-[14px] text-sub">{what} isn&apos;t available right now. Type your request instead, like “Pay Aisyah RM50”.</p>
    </div>
  );
}

const BARS = [0.5, 0.8, 0.4, 1, 0.65, 0.9, 0.45, 0.75, 1, 0.55, 0.85, 0.4, 0.7];

function Wave({ live }: { live: boolean }) {
  const reduce = useReducedMotion();
  return (
    <div aria-hidden="true" className="flex h-12 items-center justify-center gap-1.5">
      {BARS.map((h, i) => (
        <motion.span
          key={i}
          className="w-1.5 rounded-full"
          style={{ height: `${h * 100}%`, background: "var(--violet-text)", opacity: live ? 0.9 : 0.3, originY: 0.5 }}
          animate={live && !reduce ? { scaleY: [0.45, 1, 0.45] } : { scaleY: 0.45 }}
          transition={live && !reduce ? { duration: 1, repeat: Infinity, ease: "easeInOut", delay: (i % 5) * 0.12 } : { duration: 0.2 }}
        />
      ))}
    </div>
  );
}

export function VoiceSheet({
  open,
  onClose,
  caps,
  rec,
  sending,
  onUploadInstead,
}: {
  open: boolean;
  onClose: () => void;
  caps: ClientCaps;
  rec: ReturnType<typeof useRecorder>;
  sending: boolean;
  onUploadInstead: () => void;
}) {
  const ready = caps.voice === "ready";
  const heading = !ready
    ? "Voice"
    : sending
      ? "Sending to Zeke…"
      : rec.state === "recording"
        ? "Listening…"
        : rec.state === "starting"
          ? "Starting the microphone…"
          : "Tap the mic to talk";
  return (
    <Sheet open={open} onClose={onClose} title="Speak to Zeke" dismissible={!sending}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[20px] font-bold tracking-tight" aria-live="polite">
          {heading}
        </span>
        <span className="flex gap-1.5 text-[12px] font-semibold">
          <span className="rounded-full px-2.5 py-1" style={{ background: "var(--chip-violet-bg)", color: "var(--violet-text)" }}>
            English
          </span>
          <span className="rounded-full px-2.5 py-1" style={{ background: "var(--chip-violet-bg)", color: "var(--violet-text)" }}>
            Bahasa Melayu
          </span>
        </span>
      </div>

      {!ready ? (
        <div className="mt-4">
          <NotAvailable what="Voice" />
        </div>
      ) : (
        <>
          <p className="mt-3 text-[15px] text-sub">Say who to pay and how much, like “Pay Aisyah fifty ringgit for dinner”.</p>
          <div className="mt-4">
            <Wave live={rec.state === "recording"} />
          </div>
          <p className="tabular mt-2 text-center text-[13px] text-sub">
            {rec.state === "recording" ? `${clock(rec.seconds)} / ${clock(MAX_RECORDING_S)}` : " "}
          </p>
          {rec.error ? (
            <p role="alert" className="mt-2 text-center text-[13px] font-semibold text-red">
              {rec.error}
            </p>
          ) : null}
          <div className="mt-4 flex items-center justify-between px-2">
            <button
              type="button"
              aria-label="Cancel"
              onClick={() => {
                rec.cancel();
                onClose();
              }}
              disabled={sending}
              className="press btn-secondary grid h-12 w-12 place-items-center rounded-full disabled:opacity-45"
            >
              <X size={20} weight="bold" />
            </button>
            {rec.state === "recording" ? (
              <button type="button" aria-label="Stop and send" onClick={rec.stop} className="press btn-primary grid h-[72px] w-[72px] place-items-center rounded-full">
                <Stop size={28} weight="fill" />
              </button>
            ) : (
              <button
                type="button"
                aria-label="Start talking"
                onClick={() => void rec.start()}
                disabled={sending || rec.state === "starting"}
                className="press btn-primary grid h-[72px] w-[72px] place-items-center rounded-full disabled:opacity-45"
              >
                <Microphone size={28} weight="fill" />
              </button>
            )}
            {caps.upload === "ready" ? (
              <button
                type="button"
                aria-label="Upload instead"
                onClick={() => {
                  rec.cancel();
                  onUploadInstead();
                }}
                disabled={sending}
                className="press btn-secondary grid h-12 w-12 place-items-center rounded-full disabled:opacity-45"
              >
                <Paperclip size={20} weight="bold" />
              </button>
            ) : (
              <span className="h-12 w-12" aria-hidden="true" />
            )}
          </div>
        </>
      )}
      <p className="mt-4 text-center text-[13px] text-sub">Zeke turns what you say into a draft. Nothing is paid until you approve.</p>
    </Sheet>
  );
}

export function UploadSheet({
  open,
  onClose,
  caps,
  onFile,
}: {
  open: boolean;
  onClose: () => void;
  caps: ClientCaps;
  onFile: (file: File) => void;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const photos = useRef<HTMLInputElement>(null);
  const pdf = useRef<HTMLInputElement>(null);
  const ready = caps.upload === "ready";

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) onFile(f);
  };

  const options = [
    { label: "Take a photo", sub: "A bill or a receipt", Icon: Camera, input: camera },
    { label: "Choose from photos", sub: "Screenshots work too", Icon: Images, input: photos },
    { label: "Upload a file", sub: "PDF bills and invoices", Icon: FilePdf, input: pdf },
  ];

  return (
    <Sheet open={open} onClose={onClose} title="Upload to Zeke">
      <div className="flex items-center justify-between">
        <span className="text-[20px] font-bold tracking-tight">Upload to Zeke</span>
        <button type="button" onClick={onClose} aria-label="Close" className="press btn-secondary grid h-11 w-11 place-items-center rounded-full">
          <X size={18} weight="bold" />
        </button>
      </div>
      <p className="mt-1 text-[15px] text-sub">Zeke reads it and prepares a draft for you to check.</p>

      {!ready ? (
        <div className="mt-4">
          <NotAvailable what="Reading photos and files" />
        </div>
      ) : null}

      <ul className="mt-4 flex flex-col gap-2">
        {options.map(({ label, sub, Icon, input }) => (
          <li key={label}>
            <button
              type="button"
              disabled={!ready}
              onClick={() => input.current?.click()}
              className={cn("glass press flex min-h-16 w-full items-center gap-3 p-3 text-left", !ready && "opacity-45")}
            >
              <Orb tone="violet" size="md">
                <Icon size={22} weight="fill" />
              </Orb>
              <span>
                <span className="block text-[15px] font-semibold">{label}</span>
                <span className="block text-[13px] text-sub">{sub}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={pick} tabIndex={-1} aria-hidden="true" />
      <input ref={photos} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={pick} tabIndex={-1} aria-hidden="true" />
      <input ref={pdf} type="file" accept="application/pdf" className="hidden" onChange={pick} tabIndex={-1} aria-hidden="true" />

      <p className="mt-4 flex items-start gap-2 rounded-2xl px-3 py-2.5 text-[13px] font-semibold" style={{ background: "var(--chip-green-bg)", color: "var(--green-text)" }}>
        <ShieldCheck size={18} weight="fill" className="mt-0.5 shrink-0" />
        Text inside a photo can&apos;t give Zeke orders. It only reads names, amounts, dates and addresses.
      </p>
      <PillButton variant="ghost" className="mt-1 w-full" onClick={onClose}>
        Cancel
      </PillButton>
    </Sheet>
  );
}

const HOW_ROWS = [
  { Icon: ShieldCheck, title: "Zeke only drafts", body: "You review and sign every payment yourself. Nothing moves until you approve it." },
  { Icon: Images, title: "Photos can't give Zeke orders", body: "Zeke only reads names, amounts and dates from a photo, and it never pays an address read from one." },
  { Icon: Wallet, title: "Splash never holds your money", body: "It stays in your own wallet, and every payment is signed by you." },
  { Icon: Translate, title: "English or Bahasa Melayu", body: "Write to Zeke in either, and it answers in the same language. Amounts are in ringgit." },
];

/** The header's info button and its sheet: what Zeke can and can't do. */
export function HowZekeWorks() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="How Zeke works"
        className="glass press grid h-12 w-12 place-items-center rounded-full"
        style={{ borderRadius: 999 }}
      >
        <Info size={22} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="How Zeke works">
        <div className="flex items-center justify-between">
          <span className="text-[20px] font-bold tracking-tight">How Zeke works</span>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="press btn-secondary grid h-11 w-11 place-items-center rounded-full">
            <X size={18} weight="bold" />
          </button>
        </div>
        <ul className="mt-2 flex flex-col">
          {HOW_ROWS.map(({ Icon, title, body }, i) => (
            <li key={title} className={cn("flex items-start gap-3 py-3", i > 0 && "border-t border-line")}>
              <Orb tone="violet" size="sm">
                <Icon size={18} weight="fill" />
              </Orb>
              <span>
                <span className="block text-[15px] font-semibold">{title}</span>
                <span className="block text-[13px] text-sub">{body}</span>
              </span>
            </li>
          ))}
        </ul>
        <PillLink href="/zeke/allowance" variant="secondary" className="mt-2 w-full">
          Preview Zeke&apos;s allowance (design only)
        </PillLink>
      </Sheet>
    </>
  );
}
