"use client";

import { networkFeeLabel } from "@/lib/fees";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Export, Microphone, Paperclip, ShieldCheck, ShieldWarning } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { ZekeArt } from "@/components/zeke/zeke-art";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { Amount } from "@/components/glass/amount";
import { PillButton } from "@/components/glass/pill-button";
import { ApproveSheet } from "@/components/pay/approve-sheet";
import { SuccessTick } from "@/components/pay/success-tick";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useBalances, useJson } from "@/lib/client/hooks";
import { arrivedAt, buildTooOldToSign, STALE_BUILD_MESSAGE } from "@/lib/client/tx-errors";
import { base64ToBytes } from "@/lib/client/pay";
import { cachedProofHeaders, cachedWalletProof, pollRecord, proofJson, releaseHoldQuietly, useWalletProof } from "@/lib/client/wallet-proof";
import { formatRinggit, formatUnits } from "@/lib/money";
import { publicConfig, solscanTx } from "@/lib/config";
import { REDUCED_MOTION_QUERY } from "@/lib/motion";
import { formatBps } from "@/lib/earn";
import { cn } from "@/lib/cn";
import { tokensFor, type TokenSymbol } from "@/lib/solana/tokens";
import type { ActivityItem } from "@/lib/activity";
import { draftPhase, type DraftSending, type ZekeDraft } from "@/lib/zeke/draft";
import { asLang, detectLang, zekeText, type Lang } from "@/lib/zeke/copy";
import { editHref, isSpendingQuestion, pickPayToken, spendingThisWeek, type WeekSpending } from "@/lib/zeke/insights";
import { CLEAR_CHAT_EVENT, clearChat, fetchChat, fetchOpenDrafts, prepareUpload, proofForm, type ClientCaps } from "@/components/zeke/zeke-client";
import { UploadSheet, VoiceSheet, useRecorder } from "@/components/zeke/zeke-sheets";
import {
  Avatar,
  DraftCard,
  EarnSuggestion,
  MessageIn,
  MyBubble,
  ReadCard,
  RefusalCard,
  ResultBubble,
  SpendingAnswer,
  StarterCards,
  ZekeBubble,
  displayName,
  receiptHref,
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
  /** The server's hold on today's send limit for this build; released if the sheet closes unsigned. */
  holdId?: string;
}

/** What the screen that opened Zeke asked for: Home's mic and paperclip. */
export type ZekeMode = "speak" | "upload";

type Msg =
  | { id: string; kind: "zeke"; text: string; tone?: "plain" | "error" }
  | { id: string; kind: "me"; text: string; via: "typed" | "voice" | "upload"; seconds?: number }
  | { id: string; kind: "draft"; draft: ZekeDraft }
  | { id: string; kind: "refused"; reason: string; injection: boolean }
  | { id: string; kind: "read"; read: ReadResult }
  | { id: string; kind: "result"; text: string; tone: "paid" | "closed" | "failed"; receipt?: string | null; solscan?: string | null; lang: Lang }
  | { id: string; kind: "spending"; data: WeekSpending; lang: Lang };

/** A message as /api/zeke/messages returns it. */
interface StoredMsg {
  id: string;
  role: "user" | "zeke";
  kind: "text" | "draft" | "result" | "error";
  text: string;
  draftId: string | null;
  lang: string;
  draft?: ZekeDraft;
}

type DraftReply = ({ status: "draft"; draft: ZekeDraft } | { status: "refused"; code: string; reason: string }) & { lang?: Lang };
type ExtractReply = ({ status: "ok" } & ReadResult) | { status: "refused" | "unreadable"; reason: string };
type RecordReply = { status: "sent"; transferId?: string } | { status: "rejected"; reason?: string } | { status: "pending" };

const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()));

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));
const UPLOAD_PREFIX = "From an upload: ";
/** Signed, but not confirmed from here yet. */
const STILL_CONFIRMING = "Signed and sent to Solana, still confirming. Check Recent activity before paying again.";
/** How long the screen keeps checking a signed draft before leaving it to the next visit. */
const WATCH_MS = 10 * 60_000;

/** Saved history back into chat messages. Draft and result cards use the draft as it is now. */
function fromStored(m: StoredMsg): Msg | null {
  if (m.role === "user") {
    const upload = m.text.startsWith(UPLOAD_PREFIX);
    return { id: m.id, kind: "me", text: upload ? m.text.slice(UPLOAD_PREFIX.length) : m.text, via: upload ? "upload" : "typed" };
  }
  switch (m.kind) {
    case "draft":
      return m.draft ? { id: m.id, kind: "draft", draft: m.draft } : { id: m.id, kind: "zeke", text: m.text };
    case "result": {
      const paid = m.draft?.status === "approved";
      return {
        id: m.id,
        kind: "result",
        text: m.text,
        tone: paid ? "paid" : "closed",
        receipt: paid && m.draft?.txSig ? receiptHref(m.draft.txSig) : null,
        lang: asLang(m.lang),
      };
    }
    case "error":
      return { id: m.id, kind: "refused", reason: m.text, injection: false };
    default:
      return m.text ? { id: m.id, kind: "zeke", text: m.text } : null;
  }
}

function SignInCard({ configured, login }: { configured: boolean; login: () => void }) {
  return (
    <GlassCard data-rise strong className="flex flex-col items-start gap-3 p-5">
      <ZekeFace size="lg" />
      <h2 className="text-[20px] font-bold">Sign in to use Zeke</h2>
      <p className="text-[15px] text-sub">Zeke drafts payments from what you type, say or upload. You check and sign every one yourself.</p>
      {configured ? <PillButton onClick={login}>Sign in</PillButton> : <p className="text-[13px] text-sub">Sign-in is unavailable right now.</p>}
    </GlassCard>
  );
}

export function ZekeScreen({ caps, suggestion, mode }: { caps: ClientCaps; suggestion?: string; mode?: ZekeMode }) {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  if (!wallet.configured || !address) return <SignInCard configured={wallet.configured} login={wallet.login} />;
  return <ZekeChat caps={caps} address={address} suggestion={suggestion} mode={mode} />;
}

function ZekeChat({ caps, address, suggestion, mode }: { caps: ClientCaps; address: string; suggestion?: string; mode?: ZekeMode }) {
  const wallet = useSplashWallet();
  const getProof = useWalletProof();
  const me = useJson<{ handle: string | null }>(`/api/me?wallet=${address}`);
  const contacts = useJson<{ items: Array<{ handle: string; address: string }> }>(`/api/contacts?wallet=${address}`);
  const balances = useBalances(address);
  const tokens = tokensFor(publicConfig.cluster);

  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [thinking, setThinking] = useState(false);
  // /zeke?mode=speak or ?mode=upload (Home's mic and paperclip) arrives with
  // that sheet open. Not set up here: just the chat, no sheet and no warning.
  const [sheet, setSheet] = useState<"none" | "voice" | "upload">(() =>
    mode === "speak" && caps.voice === "ready" ? "voice" : mode === "upload" && caps.upload === "ready" ? "upload" : "none",
  );
  const [voiceSending, setVoiceSending] = useState(false);
  const [readBusy, setReadBusy] = useState(false);
  /** The language the person last wrote in; Zeke's own replies follow it. */
  const [lang, setLang] = useState<Lang>("en");
  const say = zekeText(lang);
  /** A short note above the composer (tools not set up, chat cleared). */
  const [note, setNote] = useState<string | null>(null);

  const [active, setActive] = useState<ZekeDraft | null>(null);
  const [built, setBuilt] = useState<Built | null>(null);
  // When that build arrived, on this device's clock. Checked before signing:
  // the blockhash inside it is only good for about a minute.
  const [builtAt, setBuiltAt] = useState<number | null>(null);
  const [approveOpen, setApproveOpen] = useState(false);
  const [acked, setAcked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paid, setPaid] = useState<{ signature: string; transferId: string; at: string; built: Built } | null>(null);
  const [copied, setCopied] = useState(false);
  /** The draft confirm() is checking itself; the background watcher leaves it alone. */
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const input = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const watching = useRef(new Set<string>());
  /** True once the current build was signed: its hold is spent, never released. */
  const signedBuild = useRef(false);
  /** Home's mic or paperclip opens its sheet once, on arrival. */
  const modeDone = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!msgs.length) return;
    const reduce = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    end.current?.scrollIntoView({ block: "end", behavior: reduce ? "auto" : "smooth" });
  }, [msgs.length]);

  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(null), 5_000);
    return () => window.clearTimeout(t);
  }, [note]);

  // The saved chat and any drafts still open (or signed and waiting for
  // Solana) come back after a reload. Only with a proof already in this tab:
  // opening Zeke never asks the wallet to sign.
  useEffect(() => {
    const proof = cachedWalletProof(address);
    if (!proof) return;
    let live = true;
    void Promise.all([fetchChat<StoredMsg>(proof), fetchOpenDrafts<ZekeDraft>(proof)]).then(([chat, drafts]) => {
      if (!live) return;
      const history = chat.map(fromStored).filter((m): m is Msg => m !== null);
      if (!history.length && !drafts.items.length && !drafts.sending.length) return;
      const last = chat.at(-1);
      if (last) setLang(asLang(last.lang));
      setMsgs((prev) => {
        const shown = new Set([...history, ...prev].flatMap((m) => (m.kind === "draft" ? [m.draft.id] : [])));
        const extra: Msg[] = [...drafts.sending, ...drafts.items]
          .filter((d) => !shown.has(d.id))
          .map((d) => ({ id: `restored-${d.id}`, kind: "draft", draft: d }));
        return [...history, ...extra, ...prev];
      });
    });
    return () => {
      live = false;
    };
  }, [address]);

  const push = useCallback((...m: Msg[]) => setMsgs((prev) => [...prev, ...m]), []);
  const updateDraft = useCallback(
    (id: string, patch: Partial<ZekeDraft>) =>
      setMsgs((prev) => prev.map((m) => (m.kind === "draft" && m.draft.id === id ? { ...m, draft: { ...m.draft, ...patch } } : m))),
    [],
  );

  const decimalsOf = useCallback((symbol: string) => tokens.find((t) => t.symbol === symbol)?.decimals ?? 6, [tokens]);
  const payFor = useCallback(
    (d: Pick<ZekeDraft, "amountSen">) =>
      balances.data
        ? pickPayToken(
            balances.data.tokens,
            BigInt(d.amountSen),
            tokens.map((t) => t.symbol),
          )
        : null,
    [balances.data, tokens],
  );
  const tokenText = (s: DraftSending | null | undefined) => (s ? `${formatUnits(BigInt(s.amountBase), decimalsOf(s.symbol), 2)} ${s.symbol}` : null);

  // ---- Closing drafts and posting the result in the chat -----------------

  /** Tell the server a draft closed. Background calls only use a proof already in this tab. */
  async function closeOnServer(d: ZekeDraft, body: Record<string, unknown>, ask: boolean) {
    try {
      const proof = ask ? await getProof() : cachedWalletProof(address);
      if (!proof) return;
      await proofJson(`/api/zeke/draft/${d.id}`, proof, body);
    } catch {
      /* the server also works out expiry and payment on its own */
    }
  }

  function cancelDraft(d: ZekeDraft) {
    updateDraft(d.id, { status: "rejected" });
    push({ id: uid(), kind: "result", tone: "closed", text: say.cancelledResult(formatRinggit(BigInt(d.amountSen)), d.to.handle), lang });
    void closeOnServer(d, { status: "rejected" }, true);
  }

  function expireDraft(d: ZekeDraft) {
    // A signed draft never expires: its money may be moving.
    if (d.txSig || d.status !== "draft") return;
    updateDraft(d.id, { status: "expired" });
    push({ id: uid(), kind: "result", tone: "closed", text: say.expiredResult(formatRinggit(BigInt(d.amountSen)), d.to.handle), lang });
    void closeOnServer(d, { status: "rejected" }, false);
  }

  function settleSent(d: ZekeDraft, transferId?: string) {
    updateDraft(d.id, { status: "approved" });
    push({
      id: uid(),
      kind: "result",
      tone: "paid",
      text: say.paidResult(formatRinggit(BigInt(d.amountSen)), d.to.handle, tokenText(d.sending)),
      receipt: transferId ? `/receipt/send/${transferId}` : d.txSig ? receiptHref(d.txSig) : null,
      lang,
    });
    balances.reload();
    contacts.reload();
  }

  function settleFailed(d: ZekeDraft) {
    updateDraft(d.id, { status: "rejected" });
    push({ id: uid(), kind: "result", tone: "failed", text: say.failedResult, solscan: d.txSig ? solscanTx(d.txSig) : null, lang });
    void closeOnServer(d, { status: "rejected", failed: true }, false);
  }

  const recordBody = (d: ZekeDraft) => ({
    signature: d.txSig,
    from: address,
    to: d.to.handle,
    toAddress: d.to.address,
    symbol: d.sending!.symbol,
    amountBase: d.sending!.amountBase,
    draftId: d.id,
  });

  // Signed drafts keep checking /api/send/record (idempotent) until Solana
  // confirms or rejects them, also after a reload.
  const sendingDrafts = useMemo(
    () =>
      msgs.flatMap((m) =>
        m.kind === "draft" && m.draft.id !== confirmingId && draftPhase(m.draft) === "sending" && m.draft.txSig && m.draft.sending ? [m.draft] : [],
      ),
    [msgs, confirmingId],
  );
  const sendingKey = sendingDrafts.map((d) => d.id).join(",");
  useEffect(() => {
    for (const d of sendingDrafts) {
      if (watching.current.has(d.id)) continue;
      watching.current.add(d.id);
      void (async () => {
        const until = Date.now() + WATCH_MS;
        try {
          while (alive.current && Date.now() < until) {
            try {
              // Only with a proof already in hand: never ask for a signature from a background check.
              const proof = cachedWalletProof(address);
              if (!proof) throw new Error("no proof yet");
              const r = await proofJson<RecordReply>("/api/send/record", proof, recordBody(d));
              if (r.status === "sent") return settleSent(d, r.transferId);
              if (r.status === "rejected") return settleFailed(d);
            } catch {
              /* transient: keep checking */
            }
            await sleep(4_000);
          }
        } finally {
          watching.current.delete(d.id);
        }
      })();
    }
    // Keyed on the ids: the loop reads the draft it started with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sendingKey]);

  // "Clear chat" from the How Zeke works sheet. Open and sending drafts stay.
  useEffect(() => {
    const onClear = async () => {
      try {
        await clearChat(await getProof());
        setMsgs((prev) => prev.filter((m) => m.kind === "draft" && ["open", "sending"].includes(draftPhase(m.draft))));
        setNote(zekeText(lang).cleared);
      } catch (e) {
        setNote(e instanceof Error ? e.message : "Couldn't clear the chat.");
      }
    };
    const listener = () => void onClear();
    window.addEventListener(CLEAR_CHAT_EVENT, listener);
    return () => window.removeEventListener(CLEAR_CHAT_EVENT, listener);
  }, [getProof, lang]);

  // ---- Asking Zeke -------------------------------------------------------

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
    // "What did I spend this week?" is answered read-only, never parsed as a payment.
    if (isSpendingQuestion(t)) return showSpending(t);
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

  const payText = (handle: string, sen: string) => `${say.payVerb} @${handle} RM${formatUnits(BigInt(sen), 2, 2)}`;

  /** "Spending this week": read-only, from the activity feed. Not a draft. */
  async function showSpending(asked?: string) {
    if (thinking) return;
    // A spending question carries no payment verb, so detectLang falls back
    // to the words themselves - "perbelanjaan" is Malay, "pengeluaran" is
    // Indonesian, and both live in its tables. The screen used to patch the
    // guess here with a regex whose word boundaries were literal backspace
    // bytes, so it never fired; the knowledge belongs in one place anyway.
    const l = asked ? detectLang(asked) : lang;
    if (asked) setLang(l);
    push({ id: uid(), kind: "me", text: asked ?? zekeText(l).spendingChip, via: "typed" });
    setThinking(true);
    try {
      const r = await fetch(`/api/activity?owner=${address}`, { cache: "no-store", headers: cachedProofHeaders(address) });
      if (!r.ok) throw new Error("activity");
      const data = (await r.json()) as { items?: ActivityItem[] };
      push({ id: uid(), kind: "spending", data: spendingThisWeek(data.items ?? []), lang: l });
    } catch {
      push({ id: uid(), kind: "zeke", tone: "error", text: zekeText(l).spendingError });
    } finally {
      setThinking(false);
    }
  }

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

  const voiceReady = caps.voice === "ready";
  const uploadReady = caps.upload === "ready";

  function openVoice() {
    if (!voiceReady) return setNote(say.voiceOff);
    setSheet("voice");
    void rec.start();
  }

  function openUpload() {
    if (!uploadReady) return setNote(say.uploadOff);
    setSheet("upload");
  }

  // Arrived with ?mode= (the sheet is already open, see above): start the mic
  // once, and drop ?mode from the address so a reload doesn't reopen it.
  useEffect(() => {
    if (modeDone.current || !mode) return;
    modeDone.current = true;
    const url = new URL(window.location.href);
    url.searchParams.delete("mode");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    if (mode === "speak" && voiceReady) void rec.start();
    // Runs once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  // ---- Review, sign, confirm --------------------------------------------

  async function review(d: ZekeDraft) {
    const phase = draftPhase(d);
    if (phase === "expired") return expireDraft(d);
    // A signed ("sending") or closed draft is never offered for approval again.
    if (phase !== "open") return;
    setError(null);
    setActive(d);
    setBusy(true);
    try {
      const proof = await getProof();
      const symbol = payFor(d)?.symbol ?? "USDC";
      // Built on the server from the draft itself; refused once it's signed.
      const b = await proofJson<Built>(`/api/zeke/draft/${d.id}/build`, proof, { symbol });
      if (b.to.address !== d.to.address || b.amountSen !== d.amountSen) {
        push({ id: uid(), kind: "refused", injection: false, reason: say.handleMoved(d.to.handle) });
        return;
      }
      signedBuild.current = false;
      setBuilt(b);
      setBuiltAt(arrivedAt());
      setAcked(!b.firstTime);
      setApproveOpen(true);
    } catch (e) {
      push({ id: uid(), kind: "zeke", tone: "error", text: e instanceof Error ? e.message : say.couldntPrepare });
    } finally {
      setBusy(false);
    }
  }

  /** Note the signature on the draft right away, before Solana confirms. Retried briefly. */
  async function markSending(d: ZekeDraft, signature: string, sending: DraftSending) {
    for (let n = 0; n < 3; n++) {
      try {
        const proof = await getProof();
        await proofJson(`/api/zeke/draft/${d.id}`, proof, { action: "sending", signature, symbol: sending.symbol, amountBase: sending.amountBase });
        return;
      } catch {
        await sleep(800);
      }
    }
  }

  async function confirm() {
    if (!built || !active) return;
    // Never hand the wallet a transaction the network will refuse. Past the
    // window it fails as "Something went wrong" over a retry button that
    // re-sends the same dead transaction, and our own Cancel is disabled by
    // then because a payment is in flight. Stopping here, before `busy`, is
    // what keeps this sheet answerable.
    if (buildTooOldToSign(builtAt, arrivedAt())) {
      setError(STALE_BUILD_MESSAGE);
      return;
    }
    const d = active;
    const b = built;
    setBusy(true);
    setError(null);
    setStatus("Waiting for your approval…");
    let signature: string;
    try {
      signature = await wallet.signAndSend(base64ToBytes(b.wire));
    } catch (e) {
      setError(e instanceof Error ? e.message : "The send didn't go through. No money moved.");
      setBusy(false);
      setStatus(null);
      return;
    }
    signedBuild.current = true;
    const sending: DraftSending = { symbol: b.symbol, amountBase: b.amountBase, at: new Date().toISOString() };
    const signed: ZekeDraft = { ...d, txSig: signature, sending };
    setConfirmingId(d.id);
    updateDraft(d.id, { txSig: signature, sending });
    setStatus("Checking on Solana…");
    try {
      await markSending(d, signature, sending);
      const proof = await getProof();
      const r = await pollRecord(() => proofJson<RecordReply>("/api/send/record", proof, recordBody(signed)));
      if (r.status === "sent") {
        settleSent(signed, "transferId" in r ? r.transferId : undefined);
        setApproveOpen(false);
        setPaid({ signature, transferId: ("transferId" in r && r.transferId) || `tx_${signature}`, at: new Date().toISOString(), built: b });
      } else if (r.status === "rejected") {
        settleFailed(signed);
        setError("The transaction didn't move the expected amount. Check Solscan before trying again.");
      } else {
        // Still not confirmed: the card says "Sending…" and keeps checking.
        setApproveOpen(false);
      }
    } catch {
      // Signed, but the check couldn't run (no proof, network): the money may
      // be moving. The card keeps saying "Sending…" and checks again later.
      setApproveOpen(false);
      push({ id: uid(), kind: "zeke", tone: "error", text: STILL_CONFIRMING });
    } finally {
      setConfirmingId(null);
      setBusy(false);
      setStatus(null);
    }
  }

  // Idle USDC and Earn on: suggest moving it, with the live Jupiter Lend rate.
  const usdc = balances.data?.tokens.find((t) => t.symbol === "USDC");
  const usdcBase = BigInt(usdc?.base ?? "0");
  const earn = useEarn(usdcBase > 0n);

  // ---- Paid --------------------------------------------------------------

  if (paid) {
    const b = paid.built;
    const amountText = formatRinggit(BigInt(b.amountSen));
    const receipt = `/receipt/send/${paid.transferId}`;
    const share = async () => {
      const url = `${location.origin}${receipt}`;
      const shareText = say.shareText(amountText, b.to.handle);
      if (navigator.share) {
        await navigator.share({ title: "Splashz receipt", text: shareText, url }).catch(() => {});
      } else {
        await navigator.clipboard?.writeText(`${shareText} ${url}`).catch(() => {});
        setCopied(true);
      }
    };
    const back = () => {
      setPaid(null);
      setBuilt(null);
      setActive(null);
      setCopied(false);
    };
    return (
      <div className="flex flex-col items-center gap-3 pt-4 text-center">
        <SuccessTick tone="violet" />
        <p className="mt-2 text-[16px] text-sub">Paid to {displayName(b.to.handle)}</p>
        <Amount sen={BigInt(b.amountSen)} className="text-[52px]" countUp />
        <dl className="glass mt-3 w-full px-4 text-left">
          {[
            ["Paid with", `${formatUnits(BigInt(b.amountBase), b.decimals, 2)} ${b.symbol}`],
            ["To", `@${b.to.handle}`],
            ["Network fee", networkFeeLabel()],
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
        <p className="text-[14px] text-sub">{displayName(b.to.handle)} sees it now. Saved to Recent activity.</p>
        <div className="mt-4 grid w-full grid-cols-2 gap-3">
          <PillButton variant="secondary" size="lg" onClick={() => void share()}>
            <Export size={20} aria-hidden="true" /> Share
          </PillButton>
          <PillButton size="lg" onClick={back}>
            Done
          </PillButton>
        </div>
        {copied ? (
          <p role="status" className="text-[13px] font-semibold text-green">
            {say.copied}
          </p>
        ) : null}
        <Link href={receipt} className="press inline-flex min-h-11 items-center text-[15px] font-semibold text-teal underline-offset-4 hover:underline">
          {say.seeReceipt}
        </Link>
      </div>
    );
  }

  // ---- Chat --------------------------------------------------------------

  const people = contacts.data?.items ?? [];
  const noContacts = contacts.data !== undefined && people.length === 0;
  const fill = (example: string) => {
    setText(example);
    input.current?.focus();
  };
  const chips = [
    ...(uploadReady ? [{ label: say.readBill, run: () => setSheet("upload") }] : []),
    { label: say.spendingChip, run: () => void showSpending() },
    ...people.slice(0, 2).map((c, i) => {
      const example = i === 0 ? `Pay @${c.handle} RM10` : `Bayar @${c.handle} RM5`;
      return { label: example, run: () => fill(example) };
    }),
  ];
  const ways = voiceReady ? (uploadReady ? "Type, talk, or upload a bill or receipt." : "Type or talk.") : uploadReady ? "Type, or upload a bill or receipt." : "Type who to pay and how much.";

  const earnRate = earn && Number.isFinite(earn.vault?.rateBps) && earn.vault.rateBps > 0 ? formatBps(earn.vault.rateBps) : null;
  const showEarn = msgs.length === 0 && usdcBase > 0n && earn?.available === true;

  return (
    <>
      <div className="flex flex-col gap-3" aria-live="polite">
        {msgs.length === 0 ? (
          <div className="flex justify-center pt-1">
            <ZekeArt name="zeke-wave" width={132} priority />
          </div>
        ) : null}
        <ZekeBubble>
          Hi{me.data?.handle ? ` @${me.data.handle}` : ""}. {ways} I&apos;ll set up the payment; you approve it.
        </ZekeBubble>
        {msgs.length === 0 ? <StarterCards caps={caps} name={people[0]?.handle} suggestion={suggestion} onType={fill} onSay={openVoice} onUpload={openUpload} /> : null}
        {showEarn ? <EarnSuggestion usdc={formatUnits(usdcBase, usdc?.decimals ?? 6, 2)} rate={earnRate} lang={lang} /> : null}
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
            case "result":
              body = <ResultBubble text={m.text} tone={m.tone} receipt={m.receipt} solscan={m.solscan} lang={m.lang} />;
              break;
            case "spending":
              body = <SpendingAnswer data={m.data} lang={m.lang} />;
              break;
            case "draft":
              body = (
                <DraftCard
                  draft={m.draft}
                  lang={lang}
                  capSen={caps.capSen}
                  pay={payFor(m.draft)}
                  decimalsOf={decimalsOf}
                  busy={busy && active?.id === m.draft.id}
                  onReview={() => void review(m.draft)}
                  editHref={editHref(m.draft.to.handle, m.draft.amountSen, payFor(m.draft)?.symbol)}
                  onCancel={() => cancelDraft(m.draft)}
                  onExpire={() => expireDraft(m.draft)}
                />
              );
              break;
          }
          return <MessageIn key={m.id}>{body}</MessageIn>;
        })}
        {thinking ? (
          <p className="flex items-center gap-2 px-1 text-[13px] text-sub">
            {/* Zeke himself does the waiting, rather than a dot standing in for him. */}
            <ZekeFace size="sm" mood="thinking" />
            {zekeText(lang).thinking}
          </p>
        ) : null}
        <p className="flex items-center gap-1.5 px-1 text-[12px] text-sub">
          <ShieldWarning size={14} weight="fill" aria-hidden="true" /> Zeke only drafts. It can&apos;t pay: you approve and sign every payment.
        </p>
        <div ref={end} className="h-56" aria-hidden="true" />
      </div>

      {/* The composer sits 12px above the nav pill; a solid band runs from it down behind the nav, so the thread never shows through. */}
      <div className="fixed inset-x-0 bottom-[calc(22px+72px+12px+env(safe-area-inset-bottom))] z-30 mx-auto w-full max-w-[440px] px-4 pt-2" style={{ background: "var(--bg-base)" }}>
        <div aria-hidden="true" className="absolute inset-x-0 top-full -z-10" style={{ height: "calc(22px + 72px + 12px + env(safe-area-inset-bottom))", background: "var(--bg-base)" }} />
        {note ? (
          <p role="status" className="mb-2 rounded-2xl px-3 py-2 text-[13px] font-semibold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
            {note}
          </p>
        ) : null}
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
          <button
            type="button"
            onClick={openUpload}
            aria-label={uploadReady ? "Upload a photo or file" : "Upload a photo or file (not set up on this deployment)"}
            aria-disabled={uploadReady ? undefined : true}
            className={cn("press grid h-11 w-11 shrink-0 place-items-center rounded-full text-sub", !uploadReady && "opacity-40")}
          >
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
          <button
            type="button"
            onClick={openVoice}
            aria-label={voiceReady ? "Speak to Zeke" : "Speak to Zeke (not set up on this deployment)"}
            aria-disabled={voiceReady ? undefined : true}
            className={cn("press grid h-11 w-11 shrink-0 place-items-center rounded-full text-sub", !voiceReady && "opacity-40")}
          >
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
        lang={lang}
      />
      <UploadSheet open={sheet === "upload"} onClose={() => setSheet("none")} caps={caps} onFile={(f) => void onFile(f)} />

      {built && active ? (
        <ApproveSheet
          open={approveOpen}
          onClose={() => {
            setApproveOpen(false);
            // Closed without signing: give back the hold on today's limit.
            if (!signedBuild.current && !busy) releaseHoldQuietly(address, built.holdId);
          }}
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
          summary={publicConfig.feesSponsored ? "Free between Splashz users · arrives in seconds" : "Arrives in seconds"}
          rows={[
            { label: "To", value: `@${built.to.handle}${built.firstTime ? "" : " · sent before"}` },
            { label: "From", value: `Your wallet · ${formatUnits(BigInt(built.amountBase), built.decimals, 2)} ${built.symbol}` },
            { label: "Network fee", value: networkFeeLabel() },
            ...(built.createsAccount ? [{ label: "One-time setup", value: `Opens their ${built.symbol} account (~0.002 SOL rent, yours)` }] : []),
          ]}
          details={[
            { label: "Their wallet", value: built.to.address },
            { label: "Memo", value: "Splash send" },
            { label: "RM price", value: `CoinGecko, ${new Date(built.priceAsOf).toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit" })}` },
          ]}
          notice={
            <div className="flex flex-col gap-2">
              {built.firstTime ? (
                <label className="flex items-start gap-3 rounded-2xl px-3 py-3 text-[13px]" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
                  <ShieldWarning size={20} weight="fill" className="mt-0.5 shrink-0" />
                  <span className="flex-1">
                    <span className="block font-semibold">First time sending to @{built.to.handle}</span>
                    Check with them that their wallet ends in <span className="font-mono font-bold">{built.to.address.slice(-6)}</span>.
                  </span>
                  <input type="checkbox" checked={acked} onChange={(e) => setAcked(e.target.checked)} className="mt-1 h-5 w-5 accent-[var(--teal-text)]" aria-label="I checked the address" />
                </label>
              ) : null}
              {/* The build already passed the daily cap check on the server. */}
              <p className="flex items-center gap-1.5 px-1 text-[13px] text-sub">
                <ShieldCheck size={16} weight="fill" className="shrink-0" style={{ color: "var(--green-text)" }} aria-hidden="true" />
                {say.withinLimit(formatRinggit(BigInt(caps.capSen)))}
              </p>
            </div>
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

interface EarnInfo {
  available: boolean;
  vault: { rateBps: number };
}

/** /api/earn, only when there's USDC to suggest moving. */
function useEarn(wanted: boolean): EarnInfo | null {
  return useJson<EarnInfo>(wanted ? "/api/earn" : null).data ?? null;
}
