"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Camera, ChatCircleDots, FilePdf, Images, Info, Microphone, Paperclip, QrCode, ShieldCheck, Stop, Translate, Trash, Wallet, X } from "@phosphor-icons/react";
import { Sheet } from "@/components/glass/sheet";
import { Orb } from "@/components/glass/orb";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { CLEAR_CHAT_EVENT, pickRecorderType, type ClientCaps } from "@/components/zeke/zeke-client";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { zekeText, type Lang } from "@/lib/zeke/copy";
import { BAR_COUNT, QUIET, levelsFrom } from "@/lib/zeke/wave";
import { cn } from "@/lib/cn";

export const MAX_RECORDING_S = 30;

type RecState = "idle" | "starting" | "recording";

/** MediaRecorder wrapped for one short request. Start it from a tap. */
export function useRecorder(onDone: (audio: Blob, seconds: number) => void) {
  const [state, setState] = useState<RecState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  /** The microphone's level, for the waveform. Null when not recording. */
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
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
    void audioCtx.current?.close().catch(() => {});
    audioCtx.current = null;
    setAnalyser(null);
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
    // Listen to the level for the waveform only; nothing is played or kept.
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        const ctx = new Ctx();
        const node = ctx.createAnalyser();
        node.fftSize = 256;
        node.smoothingTimeConstant = 0.6;
        ctx.createMediaStreamSource(media).connect(node);
        audioCtx.current = ctx;
        setAnalyser(node);
      }
    } catch {
      /* no waveform; recording still works */
    }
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

  return { state, seconds, error, analyser, start, stop, cancel };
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

/**
 * The waveform follows the microphone level (Web Audio AnalyserNode). Under
 * reduced motion, or with no level, the bars stay still.
 */
function Wave({ live, analyser }: { live: boolean; analyser: AnalyserNode | null }) {
  const reduce = useReducedMotion();
  const bars = useRef<Array<HTMLSpanElement | null>>([]);
  useEffect(() => {
    const set = (levels: number[]) => levels.forEach((l, i) => bars.current[i]?.style.setProperty("transform", `scaleY(${l})`));
    if (!live || !analyser || reduce) {
      set(Array.from({ length: BAR_COUNT }, () => (live ? 0.45 : QUIET * 2)));
      return;
    }
    const data = new Uint8Array(analyser.frequencyBinCount);
    let frame = 0;
    const tick = () => {
      analyser.getByteFrequencyData(data);
      set(levelsFrom(data));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [live, analyser, reduce]);
  return (
    <div aria-hidden="true" className="flex h-12 items-center justify-center gap-1.5">
      {Array.from({ length: BAR_COUNT }, (_, i) => (
        <span
          key={i}
          ref={(el) => {
            bars.current[i] = el;
          }}
          className="h-full w-1.5 rounded-full"
          style={{ background: "var(--violet-text)", opacity: live ? 0.9 : 0.3, transform: `scaleY(${QUIET * 2})`, transformOrigin: "50% 50%" }}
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
  lang = "en",
}: {
  open: boolean;
  onClose: () => void;
  caps: ClientCaps;
  rec: ReturnType<typeof useRecorder>;
  sending: boolean;
  onUploadInstead: () => void;
  lang?: Lang;
}) {
  const say = zekeText(lang);
  const ready = caps.voice === "ready";
  const heading = !ready
    ? "Voice"
    : sending
      ? "Sending to Zeke…"
      : rec.state === "recording"
        ? say.listening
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
          <p className="mt-3 text-[15px] text-sub">Say who to pay and how much.</p>
          {/* A fixed example, labelled as one, so it never reads as a live transcript. */}
          <p className="mt-2 flex items-center gap-2 text-[14px]" lang={lang}>
            <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide" style={{ background: "var(--chip-violet-bg)", color: "var(--violet-text)" }}>
              {say.example}
            </span>
            <span className="text-sub">{lang === "ms" ? "“Bayar Aisyah lima puluh ringgit untuk makan”" : "“Pay Aisyah fifty ringgit for dinner”"}</span>
          </p>
          <div className="mt-4">
            <Wave live={rec.state === "recording"} analyser={rec.analyser} />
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
  // Zeke can't read QR codes yet (no decoder here), so this one is design only.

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
        <li>
          <div aria-disabled="true" className="glass flex min-h-16 w-full items-center gap-3 p-3 text-left opacity-60">
            <Orb tone="violet" size="md">
              <QrCode size={22} weight="fill" />
            </Orb>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">A friend&apos;s Splashz QR</span>
              <span className="block text-[13px] text-sub">Zeke sets up the transfer</span>
            </span>
            <span className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
              Coming soon
            </span>
          </div>
        </li>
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
  { Icon: Wallet, title: "Splashz never holds your money", body: "It stays in your own wallet, and every payment is signed by you." },
  { Icon: Translate, title: "English or Bahasa Melayu", body: "Write to Zeke in either, and it answers in the same language. Amounts are in ringgit." },
];

/** The header's info button and its sheet: what Zeke can and can't do. */
export function HowZekeWorks({ chat = true }: { chat?: boolean }) {
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const wallet = useSplashWallet();
  const signedIn = chat && wallet.configured && wallet.authenticated && Boolean(wallet.address);
  const say = zekeText("en");
  const close = () => {
    setOpen(false);
    setAsking(false);
  };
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
      <Sheet open={open} onClose={close} title="How Zeke works">
        <div className="flex items-center justify-between">
          <span className="text-[20px] font-bold tracking-tight">How Zeke works</span>
          <button type="button" onClick={close} aria-label="Close" className="press btn-secondary grid h-11 w-11 place-items-center rounded-full">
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
        {signedIn ? (
          <div className="mt-3 border-t border-line pt-3">
            <p className="flex items-start gap-3 text-[13px] text-sub">
              <ChatCircleDots size={18} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
              Zeke keeps your chat as text so it&apos;s here after a reload. Never photos or recordings.
            </p>
            {asking ? (
              <div role="group" aria-label={say.clearChat} className="mt-2 flex flex-col gap-2">
                <p className="text-[14px] font-semibold">{say.clearAsk}</p>
                <div className="grid grid-cols-2 gap-2">
                  <PillButton variant="secondary" onClick={() => setAsking(false)}>
                    {say.clearKeep}
                  </PillButton>
                  <PillButton
                    onClick={() => {
                      window.dispatchEvent(new CustomEvent(CLEAR_CHAT_EVENT));
                      close();
                    }}
                  >
                    {say.clearChat}
                  </PillButton>
                </div>
              </div>
            ) : (
              <PillButton variant="ghost" className="mt-1 w-full" onClick={() => setAsking(true)}>
                <Trash size={18} aria-hidden="true" /> {say.clearChat}
              </PillButton>
            )}
          </div>
        ) : null}
      </Sheet>
    </>
  );
}
