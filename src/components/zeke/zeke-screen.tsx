"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Microphone, Paperclip, ShieldWarning, Sparkle } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { Amount } from "@/components/glass/amount";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { ApproveSheet } from "@/components/pay/approve-sheet";
import { SuccessTick } from "@/components/pay/success-tick";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { postJson, useBalances, useJson } from "@/lib/client/hooks";
import { base64ToBytes } from "@/lib/client/pay";
import { cachedWalletProof, pollRecord, proofJson, useWalletProof } from "@/lib/client/wallet-proof";
import { formatUnits } from "@/lib/money";
import { publicConfig, solscanTx } from "@/lib/config";
import { REDUCED_MOTION_QUERY } from "@/lib/motion";
import { tokensFor, type TokenSymbol } from "@/lib/solana/tokens";
import { isExpired, type ZekeDraft } from "@/lib/zeke/draft";
import { asLang, detectLang, zekeText, type Lang } from "@/lib/zeke/copy";
import { fetchOpenDrafts, prepareUpload, proofForm, type ClientCaps } from "@/components/zeke/zeke-client";
import { UploadSheet, VoiceSheet, useRecorder } from "@/components/zeke/zeke-sheets";
import {
  Avatar,
  DraftCard,
  MessageIn,
  MyBubble,
  ReadCard,
  RefusalCard,
  StarterCards,
  ZekeBubble,
  displayName,
  type ReadResult,
} from "@/components/zeke/zeke-parts";

interface Built {
  wire: string;
  simulation: { ok: boolean; error: string | null };
  to: { handle: string; address: string };
  symbol: TokenSymbol;
  decimals: number;
  amountBase: string;
  amountSen: string;
  firstTime: boolean;
  createsAccount: boolean;
  priceAsOf: string;
}

type Msg =
  | { id: string; kind: "zeke"; text: string; tone?: "plain" | "error" }
  | { id: string; kind: "me"; text: string; via: "typed" | "voice" | "upload"; seconds?: number }
  | { id: string; kind: "draft"; draft: ZekeDraft }
  | { id: string; kind: "refused"; reason: string; injection: boolean }
  | { id: string; kind: "read"; read: ReadResult };

type DraftReply = ({ status: "draft"; draft: ZekeDraft } | { status: "refused"; code: string; reason: string }) & { lang?: Lang };
type ExtractReply = ({ status: "ok" } & ReadResult) | { status: "refused" | "unreadable"; reason: string };

const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()));

function SignInCard({ configured, login }: { configured: boolean; login: () => void }) {
  return (
    <GlassCard data-rise strong className="flex flex-col items-start gap-3 p-5">
      <Orb tone="violet" size="lg">
        <Sparkle size={26} weight="fill" />
      </Orb>
      <h2 className="text-[20px] font-bold">Sign in to use Zeke</h2>
      <p className="text-[15px] text-sub">Zeke drafts payments from what you type, say or upload. You check and sign every one yourself.</p>
      {configured ? <PillButton onClick={login}>Sign in</PillButton> : <p className="text-[13px] text-sub">Sign-in is unavailable right now.</p>}
    </GlassCard>
  );
}

export function ZekeScreen({ caps }: { caps: ClientCaps }) {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  if (!wallet.configured || !address) return <SignInCard configured={wallet.configured} login={wallet.login} />;
  return <ZekeChat caps={caps} address={address} />;
}

function ZekeChat({ caps, address }: { caps: ClientCaps; address: string }) {
  const wallet = useSplashWallet();
  const getProof = useWalletProof();
  const me = useJson<{ handle: string | null }>(`/api/me?wallet=${address}`);
  const contacts = useJson<{ items: Array<{ handle: string; address: string }> }>(`/api/contacts?wallet=${address}`);
  const balances = useBalances(address);
  const tokens = tokensFor(publicConfig.cluster);

  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [thinking, setThinking] = useState(false);
  const [sheet, setSheet] = useState<"none" | "voice" | "upload">("none");
  const [voiceSending, setVoiceSending] = useState(false);
  const [readBusy, setReadBusy] = useState(false);
  /** The language the person last wrote in; Zeke's own replies follow it. */
  const [lang, setLang] = useState<Lang>("en");

  const [active, setActive] = useState<ZekeDraft | null>(null);
  const [built, setBuilt] = useState<Built | null>(null);
  const [approveOpen, setApproveOpen] = useState(false);
  const [acked, setAcked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paid, setPaid] = useState<{ signature: string; confirmed: boolean; at: string; built: Built } | null>(null);

  const input = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!msgs.length) return;
    const reduce = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    end.current?.scrollIntoView({ block: "end", behavior: reduce ? "auto" : "smooth" });
  }, [msgs.length]);

  // Drafts still open from before a reload come back as cards. Only with a
  // proof already in this tab: opening Zeke never asks the wallet to sign.
  useEffect(() => {
    const proof = cachedWalletProof(address);
    if (!proof) return;
    let live = true;
    void fetchOpenDrafts<ZekeDraft>(proof).then((items) => {
      if (!live || !items.length) return;
      setMsgs((prev) => {
        const shown = new Set(prev.flatMap((m) => (m.kind === "draft" ? [m.draft.id] : [])));
        const restored: Msg[] = items.filter((d) => !shown.has(d.id)).map((d) => ({ id: `restored-${d.id}`, kind: "draft", draft: d }));
        return [...restored, ...prev];
      });
    });
    return () => {
      live = false;
    };
  }, [address]);

  const push = useCallback((...m: Msg[]) => setMsgs((prev) => [...prev, ...m]), []);
  const updateDraft = useCallback(
    (id: string, status: ZekeDraft["status"]) =>
      setMsgs((prev) => prev.map((m) => (m.kind === "draft" && m.draft.id === id ? { ...m, draft: { ...m.draft, status } } : m))),
    [],
  );

  const symbol: TokenSymbol = useMemo(() => {
    const rows = balances.data?.tokens ?? [];
    const held = tokens.map((t) => ({ symbol: t.symbol, base: BigInt(rows.find((r) => r.mint === t.mint)?.base ?? "0") }));
    return held.sort((a, b) => (b.base > a.base ? 1 : b.base < a.base ? -1 : 0))[0]?.symbol ?? "USDC";
  }, [balances.data, tokens]);

  function showDraftReply(r: DraftReply) {
    if (r.lang) setLang(asLang(r.lang));
    if (r.status === "draft") push({ id: uid(), kind: "draft", draft: r.draft });
    else push({ id: uid(), kind: "refused", reason: r.reason, injection: r.code === "injection" });
  }

  async function askDraft(body: Record<string, string>, replyLang: Lang = lang) {
    setThinking(true);
    try {
      const proof = await getProof();
      showDraftReply(await proofJson<DraftReply>("/api/zeke/draft", proof, body));
    } catch (e) {
      push({ id: uid(), kind: "zeke", tone: "error", text: e instanceof Error ? e.message : zekeText(replyLang).couldntDraft });
    } finally {
      setThinking(false);
    }
  }

  async function sendTyped(t: string) {
    const l = detectLang(t);
    setLang(l);
    push({ id: uid(), kind: "me", text: t, via: "typed" });
    await askDraft({ source: "typed", text: t }, l);
  }

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const t = text.trim();
    if (!t || thinking) return;
    setText("");
    await sendTyped(t);
  }

  const payText = (handle: string, sen: string) => `${zekeText(lang).payVerb} @${handle} RM${formatUnits(BigInt(sen), 2, 2)}`;

  const onAudio = useCallback(
    async (audio: Blob, seconds: number) => {
      setVoiceSending(true);
      try {
        const proof = await getProof();
        const form = new FormData();
        form.append("audio", audio, "zeke");
        const r = await proofForm<{ transcript: string }>("/api/zeke/transcribe", proof, form);
        setSheet("none");
        push({ id: uid(), kind: "me", text: r.transcript, via: "voice", seconds });
        setThinking(true);
        try {
          showDraftReply(await proofJson<DraftReply>("/api/zeke/draft", proof, { source: "voice", text: r.transcript }));
        } finally {
          setThinking(false);
        }
      } catch (e) {
        setSheet("none");
        push({ id: uid(), kind: "zeke", tone: "error", text: e instanceof Error ? e.message : "Zeke couldn't hear that. Try again, or type it." });
      } finally {
        setVoiceSending(false);
      }
    },
    // showDraftReply only calls push.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [getProof, push],
  );
  const rec = useRecorder(onAudio);

  function openVoice() {
    setSheet("voice");
    if (caps.voice === "ready") void rec.start();
  }

  async function onFile(file: File) {
    setSheet("none");
    push({ id: uid(), kind: "me", text: file.name || "Photo", via: "upload" });
    setThinking(true);
    try {
      const blob = await prepareUpload(file);
      const proof = await getProof();
      const form = new FormData();
      form.append("file", blob, file.type === "application/pdf" ? "bill.pdf" : "bill.jpg");
      const r = await proofForm<ExtractReply>("/api/zeke/extract", proof, form);
      if (r.status === "ok") push({ id: uid(), kind: "read", read: { people: r.people, amounts: r.amounts, dates: r.dates, addresses: r.addresses } });
      else if (r.status === "refused") push({ id: uid(), kind: "refused", reason: r.reason, injection: true });
      else push({ id: uid(), kind: "zeke", text: r.reason });
    } catch (e) {
      push({ id: uid(), kind: "zeke", tone: "error", text: e instanceof Error ? e.message : "Zeke couldn't read that file." });
    } finally {
      setThinking(false);
    }
  }

  async function draftFromRead(handle: string, sen: string) {
    setReadBusy(true);
    try {
      await askDraft({ source: "upload", to: handle, amountSen: sen, lang });
    } finally {
      setReadBusy(false);
    }
  }

  // Nobody on the bill is saved: the person typed the @handle, so it's a typed request.
  async function draftFromTypedHandle(handle: string, sen: string) {
    setReadBusy(true);
    try {
      await sendTyped(payText(handle, sen));
    } finally {
      setReadBusy(false);
    }
  }

  async function closeDraft(d: ZekeDraft, next: "rejected" | "approved", signature?: string) {
    try {
      const proof = await getProof();
      const r = await proofJson<{ draft: ZekeDraft }>(`/api/zeke/draft/${d.id}`, proof, next === "approved" ? { status: next, signature } : { status: next });
      updateDraft(d.id, r.draft.status);
    } catch {
      if (next === "rejected") updateDraft(d.id, "rejected");
    }
  }

  async function review(d: ZekeDraft) {
    if (isExpired(d)) {
      updateDraft(d.id, "expired");
      void closeDraft(d, "rejected");
      push({ id: uid(), kind: "zeke", text: zekeText(lang).expired });
      return;
    }
    setError(null);
    setActive(d);
    setBusy(true);
    try {
      const b = await postJson<Built>("/api/send/build", { from: address, to: d.to.handle, symbol, amountSen: d.amountSen });
      // The send is built from the @handle; it must still be the wallet Zeke drafted to.
      if (b.to.address !== d.to.address || b.amountSen !== d.amountSen) {
        push({ id: uid(), kind: "refused", injection: false, reason: zekeText(lang).handleMoved(d.to.handle) });
        return;
      }
      setBuilt(b);
      setAcked(!b.firstTime);
      setApproveOpen(true);
    } catch (e) {
      push({ id: uid(), kind: "zeke", tone: "error", text: e instanceof Error ? e.message : zekeText(lang).couldntPrepare });
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!built || !active) return;
    setBusy(true);
    setError(null);
    setStatus("Waiting for your approval…");
    try {
      const signature = await wallet.signAndSend(base64ToBytes(built.wire));
      setStatus("Checking on Solana…");
      const r = await pollRecord(() =>
        postJson<{ status: string }>("/api/send/record", { signature, from: address, to: built.to.handle, symbol: built.symbol, amountBase: built.amountBase }),
      );
      if (r.status === "rejected") throw new Error("The transaction didn't move the expected amount. Check Solscan before trying again.");
      if (r.status === "sent") void closeDraft(active, "approved", signature);
      setApproveOpen(false);
      setPaid({ signature, confirmed: r.status === "sent", at: new Date().toISOString(), built });
      balances.reload();
      contacts.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The send didn't go through. No money moved.");
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  if (paid) {
    const b = paid.built;
    return (
      <div className="flex flex-col items-center gap-3 pt-4 text-center">
        <SuccessTick tone="violet" />
        <p className="mt-2 text-[16px] text-sub">{paid.confirmed ? `Paid to ${displayName(b.to.handle)}` : "Sent. Still confirming on Solana…"}</p>
        <Amount sen={BigInt(b.amountSen)} className="text-[52px]" countUp />
        <dl className="glass mt-3 w-full px-4 text-left">
          {[
            ["Paid with", `${formatUnits(BigInt(b.amountBase), b.decimals, 2)} ${b.symbol}`],
            ["To", `@${b.to.handle}`],
            ["Network fee", "Paid by Splash"],
            ["Drafted by", "Zeke · approved by you"],
            ["Time", new Date(paid.at).toLocaleString("en-MY", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })],
          ].map(([k, v], i) => (
            <div key={k} className={`flex justify-between gap-3 py-3 text-[14px] ${i ? "border-t border-line" : ""}`}>
              <dt className="text-sub">{k}</dt>
              <dd className="text-right font-semibold">{v}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-3 border-t border-line py-3 text-[14px]">
            <dt className="text-sub">Solana transaction</dt>
            <dd>
              <a href={solscanTx(paid.signature)} target="_blank" rel="noreferrer" className="font-semibold text-teal underline-offset-2 hover:underline">
                View
              </a>
            </dd>
          </div>
        </dl>
        <p className="text-[14px] text-sub">{paid.confirmed ? `@${b.to.handle} has it now. Saved to Recent activity.` : "It will show in Recent activity once Solana confirms it."}</p>
        <div className="mt-4 grid w-full grid-cols-[1fr_1.4fr] gap-3">
          <PillButton
            variant="secondary"
            size="lg"
            onClick={() => {
              setPaid(null);
              setBuilt(null);
              setActive(null);
            }}
          >
            Back to Zeke
          </PillButton>
          <PillLink href="/" size="lg">
            Done
          </PillLink>
        </div>
      </div>
    );
  }

  const people = contacts.data?.items ?? [];
  const noContacts = contacts.data !== undefined && people.length === 0;
  const fill = (example: string) => {
    setText(example);
    input.current?.focus();
  };
  const chips = [
    ...(caps.upload === "ready" ? [{ label: "Read a bill photo", run: () => setSheet("upload") }] : []),
    ...people.slice(0, 2).map((c, i) => {
      const example = i === 0 ? `Pay @${c.handle} RM10` : `Bayar @${c.handle} RM5`;
      return { label: example, run: () => fill(example) };
    }),
  ];
  const ways = caps.voice === "ready" ? (caps.upload === "ready" ? "Type, talk, or upload a bill or receipt." : "Type or talk.") : caps.upload === "ready" ? "Type, or upload a bill or receipt." : "Type who to pay and how much.";

  return (
    <>
      <div className="flex flex-col gap-3" aria-live="polite">
        <ZekeBubble>
          Hi{me.data?.handle ? ` @${me.data.handle}` : ""}. {ways} I&apos;ll set up the payment; you approve it.
        </ZekeBubble>
        {msgs.length === 0 ? (
          <StarterCards caps={caps} name={people[0]?.handle} onType={fill} onSay={openVoice} onUpload={() => setSheet("upload")} />
        ) : null}
        {msgs.map((m) => {
          let body: React.ReactNode;
          switch (m.kind) {
            case "zeke":
              body = <ZekeBubble tone={m.tone}>{m.text}</ZekeBubble>;
              break;
            case "me":
              body = <MyBubble text={m.text} via={m.via} seconds={m.seconds} />;
              break;
            case "refused":
              body = <RefusalCard reason={m.reason} injection={m.injection} />;
              break;
            case "read":
              body = <ReadCard read={m.read} busy={readBusy || thinking} onDraft={draftFromRead} onTyped={draftFromTypedHandle} />;
              break;
            case "draft":
              body = (
                <DraftCard
                  draft={m.draft}
                  busy={busy && active?.id === m.draft.id}
                  onReview={() => void review(m.draft)}
                  onEdit={() => fill(payText(m.draft.to.handle, m.draft.amountSen))}
                  onCancel={() => void closeDraft(m.draft, "rejected")}
                  onExpire={() => updateDraft(m.draft.id, "expired")}
                />
              );
              break;
          }
          return <MessageIn key={m.id}>{body}</MessageIn>;
        })}
        {thinking ? (
          <p className="flex items-center gap-2 px-1 text-[13px] text-sub">
            <span className="dot-breathe h-2 w-2 rounded-full" style={{ background: "var(--violet-text)" }} aria-hidden="true" />
            Zeke is working on it…
          </p>
        ) : null}
        <p className="flex items-center gap-1.5 px-1 text-[12px] text-sub">
          <ShieldWarning size={14} weight="fill" aria-hidden="true" /> Zeke only drafts. It can&apos;t pay: you approve and sign every payment.
        </p>
        <div ref={end} className="h-56" aria-hidden="true" />
      </div>

      {/* Solid band from the composer down behind the nav, so the thread never shows through. */}
      <div
        className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[440px] px-4 pt-2 pb-[calc(92px+env(safe-area-inset-bottom))]"
        style={{ background: "var(--bg-base)" }}
      >
        {chips.length || noContacts ? (
          <ul className="no-scrollbar mb-2 flex gap-2 overflow-x-auto" aria-label="Suggestions">
            {chips.map((c) => (
              <li key={c.label} className="shrink-0">
                <button type="button" onClick={c.run} className="press btn-secondary min-h-11 whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold">
                  {c.label}
                </button>
              </li>
            ))}
            {noContacts ? (
              <li className="shrink-0">
                <Link href="/recipients" className="press btn-secondary inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold">
                  Save someone first
                </Link>
              </li>
            ) : null}
          </ul>
        ) : null}
        <form onSubmit={submit} className="glass flex items-center gap-1 p-1.5" style={{ borderRadius: 999 }}>
          <button type="button" onClick={() => setSheet("upload")} aria-label="Upload a photo or file" className="press grid h-11 w-11 shrink-0 place-items-center rounded-full text-sub">
            <Paperclip size={22} />
          </button>
          <input
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 160))}
            placeholder="Ask Zeke…"
            aria-label="Ask Zeke"
            enterKeyHint="send"
            autoComplete="off"
            className="min-h-11 min-w-0 flex-1 bg-transparent px-1 text-[16px] outline-none"
          />
          <button type="button" onClick={openVoice} aria-label="Speak to Zeke" className="press grid h-11 w-11 shrink-0 place-items-center rounded-full text-sub">
            <Microphone size={22} />
          </button>
          <button type="submit" aria-label="Send to Zeke" disabled={!text.trim() || thinking} className="press btn-primary grid h-11 w-11 shrink-0 place-items-center rounded-full disabled:opacity-45">
            <ArrowUp size={20} weight="bold" />
          </button>
        </form>
      </div>

      <VoiceSheet
        open={sheet === "voice"}
        onClose={() => {
          rec.cancel();
          setSheet("none");
        }}
        caps={caps}
        rec={rec}
        sending={voiceSending}
        onUploadInstead={() => setSheet("upload")}
      />
      <UploadSheet open={sheet === "upload"} onClose={() => setSheet("none")} caps={caps} onFile={(f) => void onFile(f)} />

      {built && active ? (
        <ApproveSheet
          open={approveOpen}
          onClose={() => setApproveOpen(false)}
          title="Approve Zeke's draft"
          head={
            <>
              <Avatar handle={built.to.handle} />
              <div className="min-w-0">
                <p className="text-[17px] font-bold">Send to {displayName(built.to.handle)}</p>
                <p className="text-[13px] text-sub">Drafted by Zeke{active.note ? ` · “for ${active.note}”` : ""}</p>
              </div>
            </>
          }
          amountSen={BigInt(built.amountSen)}
          summary="Free between Splash users · arrives in seconds"
          rows={[
            { label: "To", value: `@${built.to.handle}${built.firstTime ? "" : " · sent before"}` },
            { label: "From", value: `Your wallet · ${formatUnits(BigInt(built.amountBase), built.decimals, 2)} ${built.symbol}` },
            { label: "Network fee", value: "Paid by Splash" },
            ...(built.createsAccount ? [{ label: "One-time setup", value: `Opens their ${built.symbol} account (~0.002 SOL rent, yours)` }] : []),
          ]}
          details={[
            { label: "Their wallet", value: built.to.address },
            { label: "Memo", value: "Splash send" },
            { label: "RM price", value: `CoinGecko, ${new Date(built.priceAsOf).toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit" })}` },
          ]}
          notice={
            built.firstTime ? (
              <label className="flex items-start gap-3 rounded-2xl px-3 py-3 text-[13px]" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
                <ShieldWarning size={20} weight="fill" className="mt-0.5 shrink-0" />
                <span className="flex-1">
                  <span className="block font-semibold">First time sending to @{built.to.handle}</span>
                  Check with them that their wallet ends in <span className="font-mono font-bold">{built.to.address.slice(-6)}</span>.
                </span>
                <input type="checkbox" checked={acked} onChange={(e) => setAcked(e.target.checked)} className="mt-1 h-5 w-5 accent-[var(--teal-text)]" aria-label="I checked the address" />
              </label>
            ) : null
          }
          checks={built.firstTime ? { ok: acked, text: acked ? "Address checked" : "Tick the box once you've checked" } : { ok: true, text: `You've sent to @${built.to.handle} before` }}
          simulation={{ ran: true, ok: built.simulation.ok, error: built.simulation.error }}
          confirmLabel="Approve and send"
          onConfirm={confirm}
          busy={busy}
          status={status}
          error={error}
        />
      ) : null}
    </>
  );
}
