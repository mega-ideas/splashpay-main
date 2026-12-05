"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { At, PaperPlaneTilt, ShieldWarning, UserCirclePlus, WarningCircle } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { Amount } from "@/components/glass/amount";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { ApproveSheet } from "@/components/pay/approve-sheet";
import { Keypad, amountToSen } from "@/components/pay/keypad";
import { SuccessTick } from "@/components/pay/success-tick";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { postJson, useBalances, useJson, usePrices } from "@/lib/client/hooks";
import { base64ToBytes } from "@/lib/client/pay";
import { pollRecord, proofJson, useWalletProof } from "@/lib/client/wallet-proof";
import { checkHandle, normalizeHandle } from "@/lib/handles";
import { formatUnits, senToMyrcBase, senToUsdBase } from "@/lib/money";
import { EASE } from "@/lib/motion";
import { publicConfig, solscanTx } from "@/lib/config";
import { tokensFor, type TokenSymbol } from "@/lib/solana/tokens";
import { cn } from "@/lib/cn";

const TONES: OrbTone[] = ["pink", "blue", "green", "gold", "violet", "teal"];
function toneFor(handle: string): OrbTone {
  let h = 0;
  for (const c of handle) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length]!;
}

function Avatar({ handle, size = "lg" }: { handle: string; size?: "md" | "lg" }) {
  return (
    <Orb tone={toneFor(handle)} size={size}>
      <span className="text-[15px] font-bold">{handle.slice(0, 1).toUpperCase()}</span>
    </Orb>
  );
}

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

type Lookup = { state: "idle" } | { state: "looking" } | { state: "found"; handle: string; address: string } | { state: "missing"; reason: string };

function HandleClaim({ address }: { address: string }) {
  const me = useJson<{ handle: string | null }>(`/api/me?wallet=${address}`);
  const getProof = useWalletProof();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const check = value ? checkHandle(value) : null;

  if (me.loading || me.error) return null;
  if (me.data?.handle) {
    return (
      <p data-rise className="px-1 text-[13px] text-sub">
        Friends can send to you at <span className="font-semibold text-ink">@{me.data.handle}</span>
      </p>
    );
  }

  async function claim() {
    if (!check?.ok) return;
    setBusy(true);
    setError(null);
    try {
      const proof = await getProof();
      await proofJson("/api/me/handle", proof, { handle: check.handle });
      setOpen(false);
      me.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save that handle.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button data-rise type="button" onClick={() => setOpen(true)} className="glass press flex items-center gap-3 p-3 text-left">
        <Orb tone="teal" size="md">
          <UserCirclePlus size={20} weight="fill" />
        </Orb>
        <span className="flex-1">
          <span className="block text-[15px] font-semibold">Get your @handle</span>
          <span className="block text-[13px] text-sub">So friends can send to you without an address.</span>
        </span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Choose your @handle">
        <label className="glass flex items-center gap-2 rounded-2xl px-4" style={{ borderRadius: 18 }}>
          <At size={20} className="text-sub" aria-hidden="true" />
          <input
            autoFocus
            value={value}
            onChange={(e) => setValue(normalizeHandle(e.target.value))}
            placeholder="yourname"
            aria-label="Handle"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="min-h-14 flex-1 bg-transparent text-[18px] outline-none"
          />
        </label>
        <p className={cn("mt-2 px-1 text-[13px]", check && !check.ok ? "text-red" : "text-sub")}>
          {check && !check.ok ? check.reason : "3 to 20 letters, numbers or _. You sign once to prove it's your wallet; no money moves."}
        </p>
        {error ? (
          <p role="alert" className="mt-2 px-1 text-[13px] font-semibold text-red">
            {error}
          </p>
        ) : null}
        <PillButton size="lg" className="mt-4" disabled={!check?.ok || busy} onClick={claim}>
          {busy ? "Saving…" : check?.ok ? `Claim @${check.handle}` : "Claim"}
        </PillButton>
      </Sheet>
    </>
  );
}

export function SendScreen({ initialTo = "" }: { initialTo?: string }) {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const balances = useBalances(address);
  const prices = usePrices();
  const contacts = useJson<{ items: Array<{ handle: string; address: string }> }>(address ? `/api/contacts?wallet=${address}` : null);

  const [to, setTo] = useState(() => normalizeHandle(initialTo));
  const [lookup, setLookup] = useState<Lookup>({ state: "idle" });
  const [amount, setAmount] = useState("");
  const tokens = tokensFor(publicConfig.cluster);
  const [picked, setPicked] = useState<TokenSymbol | null>(null);
  const [built, setBuilt] = useState<Built | null>(null);
  const [sheet, setSheet] = useState(false);
  const [acked, setAcked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ signature: string; confirmed: boolean } | null>(null);

  // Resolve @handle as the person types (debounced).
  useEffect(() => {
    const h = normalizeHandle(to);
    if (h.length < 3) return;
    const ctrl = new AbortController();
    const t = window.setTimeout(async () => {
      setLookup({ state: "looking" });
      try {
        const r = await fetch(`/api/handles/${encodeURIComponent(h)}`, { signal: ctrl.signal });
        const body = (await r.json()) as { handle?: string; address?: string; error?: string };
        if (r.ok && body.handle && body.address) setLookup({ state: "found", handle: body.handle, address: body.address });
        else setLookup({ state: "missing", reason: body.error ?? "No Splash user with that handle." });
      } catch {
        if (!ctrl.signal.aborted) setLookup({ state: "missing", reason: "Couldn't check that handle." });
      }
    }, 300);
    return () => {
      ctrl.abort();
      window.clearTimeout(t);
    };
  }, [to]);

  const held = useMemo(() => {
    const rows = balances.data?.tokens ?? [];
    return tokens.map((t) => ({ ...t, base: BigInt(rows.find((r) => r.mint === t.mint)?.base ?? "0") }));
  }, [balances.data, tokens]);
  const symbol: TokenSymbol = picked ?? held.slice().sort((a, b) => (b.base > a.base ? 1 : -1))[0]?.symbol ?? "USDC";
  const token = held.find((t) => t.symbol === symbol) ?? held[0]!;

  const sen = amountToSen(amount);
  const rate = prices.data ? BigInt(symbol === "USDT" ? prices.data.myrPerUsdt : prices.data.myrPerUsdc) : null;
  const estBase = token.peg === "MYR" ? senToMyrcBase(sen, token.decimals) : rate && sen > 0n ? senToUsdBase(sen, rate, token.decimals) : null;
  const overBalance = estBase !== null && estBase > token.base;
  const isMe = lookup.state === "found" && lookup.address === address;
  const recipient = lookup.state === "found" && normalizeHandle(to) === lookup.handle && !isMe ? lookup : null;
  const canReview = Boolean(address && recipient && sen > 0n && !overBalance);

  async function review() {
    if (!address || !recipient) return;
    setError(null);
    setBusy(true);
    try {
      const b = await postJson<Built>("/api/send/build", { from: address, to: recipient.handle, symbol, amountSen: sen.toString() });
      setBuilt(b);
      setAcked(!b.firstTime);
      setSheet(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't prepare the send.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!built || !address) return;
    setBusy(true);
    setError(null);
    setStatus("Waiting for your approval…");
    try {
      const signature = await wallet.signAndSend(base64ToBytes(built.wire));
      setStatus("Checking on Solana…");
      const r = await pollRecord(() =>
        postJson<{ status: string; reason?: string }>("/api/send/record", {
          signature,
          from: address,
          to: built.to.handle,
          symbol: built.symbol,
          amountBase: built.amountBase,
        }),
      );
      if (r.status === "rejected") throw new Error("The transaction didn't move the expected amount. Check Solscan before trying again.");
      setSheet(false);
      setDone({ signature, confirmed: r.status === "sent" });
      balances.reload();
      contacts.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The send didn't go through. No money moved.");
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  if (!wallet.configured || !address) {
    return (
      <GlassCard data-rise strong className="flex flex-col items-start gap-3 p-5">
        <Orb tone="blue" size="lg">
          <PaperPlaneTilt size={26} weight="fill" />
        </Orb>
        <h2 className="text-[20px] font-bold">Sign in to send</h2>
        <p className="text-[15px] text-sub">Send to any Splash user by their @handle. It lands in about a second.</p>
        {wallet.configured ? (
          <PillButton onClick={wallet.login}>Sign in</PillButton>
        ) : (
          <p className="text-[13px] text-sub">Sign-in isn&apos;t set up on this deployment (NEXT_PUBLIC_PRIVY_APP_ID).</p>
        )}
      </GlassCard>
    );
  }

  if (done && built) {
    return (
      <div className="flex flex-col items-center gap-3 pt-6 text-center">
        <SuccessTick tone="blue" />
        <p className="mt-2 text-[16px] text-sub">{done.confirmed ? `Sent to @${built.to.handle}` : "Sent. Still confirming on Solana…"}</p>
        <Amount sen={BigInt(built.amountSen)} className="text-[52px]" countUp />
        <p className="text-[14px] text-sub">
          {formatUnits(BigInt(built.amountBase), built.decimals, 2)} {built.symbol} · free
        </p>
        <a href={solscanTx(done.signature)} target="_blank" rel="noreferrer" className="text-[15px] font-semibold text-teal underline-offset-2 hover:underline">
          View on Solscan
        </a>
        <div className="mt-6 grid w-full grid-cols-[1fr_1.4fr] gap-3">
          <PillButton
            variant="secondary"
            size="lg"
            onClick={() => {
              setDone(null);
              setBuilt(null);
              setAmount("");
            }}
          >
            Send again
          </PillButton>
          <PillLink href="/" size="lg">
            Done
          </PillLink>
        </div>
      </div>
    );
  }

  const handleNow = normalizeHandle(to);
  return (
    <>
      <HandleClaim address={address} />

      <label data-rise className="glass flex min-h-14 items-center gap-2 px-4" style={{ borderRadius: 22 }}>
        <At size={20} className="text-sub" aria-hidden="true" />
        <input
          value={to}
          onChange={(e) => {
            const v = normalizeHandle(e.target.value);
            setTo(v);
            if (v.length < 3) setLookup({ state: "idle" });
          }}
          placeholder="handle"
          aria-label="Send to @handle"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="min-h-12 flex-1 bg-transparent text-[17px] outline-none"
        />
        <AnimatePresence mode="wait" initial={false}>
          {recipient ? (
            <motion.span
              key="ok"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: EASE.signature }}
              className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-bold"
              style={{ background: "var(--chip-blue-bg)", color: "var(--blue-text)" }}
            >
              Splash user
            </motion.span>
          ) : handleNow.length >= 3 && lookup.state === "missing" ? (
            <motion.span key="no" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-[12px] font-semibold text-red">
              Not found
            </motion.span>
          ) : isMe ? (
            <span className="text-[12px] font-semibold text-sub">That&apos;s you</span>
          ) : null}
        </AnimatePresence>
      </label>

      {contacts.data?.items.length ? (
        <ul data-rise className="flex gap-4 overflow-x-auto px-1 pb-1" aria-label="People you've sent to">
          {contacts.data.items.map((c) => {
            const active = recipient?.handle === c.handle;
            return (
              <li key={c.handle}>
                <button type="button" onClick={() => setTo(c.handle)} className="press flex w-16 flex-col items-center gap-1.5" aria-pressed={active}>
                  <span className={cn("rounded-full p-0.5", active && "ring-2 ring-[var(--blue-text)]")}>
                    <Avatar handle={c.handle} />
                  </span>
                  <span className="max-w-full truncate text-[12px] font-semibold">@{c.handle}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      <div data-rise className="flex flex-col items-center py-2 text-center">
        <motion.div key={amount === "" ? "zero" : "val"} initial={{ opacity: 0.6, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16, ease: EASE.signature }}>
          <Amount sen={sen} className={cn("text-[64px]", sen === 0n && "opacity-40")} />
        </motion.div>
        <p className={cn("text-[13px]", overBalance ? "font-semibold text-red" : "text-sub")}>
          {overBalance
            ? `More than your ${formatUnits(token.base, token.decimals, 2)} ${symbol}`
            : `${estBase !== null ? formatUnits(estBase, token.decimals, 2) : "–"} ${symbol} · free · lands in about a second`}
        </p>
        {held.length > 1 ? (
          <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Token">
            {held.map((t) => (
              <button
                key={t.symbol}
                type="button"
                role="radio"
                aria-checked={t.symbol === symbol}
                onClick={() => setPicked(t.symbol)}
                className={cn("min-h-11 rounded-full px-4 text-[13px] font-semibold", t.symbol === symbol ? "btn-primary" : "btn-secondary")}
              >
                {t.symbol}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div data-rise>
        <Keypad value={amount} onChange={setAmount} />
      </div>

      {error && !sheet ? (
        <p role="alert" className="flex items-center gap-2 px-1 text-[13px] font-semibold text-red">
          <WarningCircle size={16} weight="fill" /> {error}
        </p>
      ) : null}

      <div className="h-20" aria-hidden="true" />
      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[480px] px-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
        <PillButton size="lg" disabled={!canReview || busy} onClick={review}>
          {busy && !sheet ? "Preparing…" : "Review"}
        </PillButton>
      </div>

      {built ? (
        <ApproveSheet
          open={sheet}
          onClose={() => setSheet(false)}
          title="Send"
          head={
            <>
              <Avatar handle={built.to.handle} size="md" />
              <div className="min-w-0">
                <p className="text-[17px] font-bold">@{built.to.handle}</p>
                <p className="text-[13px] text-sub">Splash user · ··{built.to.address.slice(-4)}</p>
              </div>
            </>
          }
          amountSen={BigInt(built.amountSen)}
          summary={`${formatUnits(BigInt(built.amountBase), built.decimals, 2)} ${built.symbol} · lands in about a second`}
          rows={[
            { label: "To", value: `@${built.to.handle}` },
            { label: "Token", value: `${formatUnits(BigInt(built.amountBase), built.decimals, 2)} ${built.symbol}` },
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
          confirmLabel={`Send to @${built.to.handle}`}
          onConfirm={confirm}
          busy={busy}
          status={status}
          error={error}
        />
      ) : null}

      <p className="sr-only" aria-live="polite">
        {recipient ? `@${recipient.handle} found` : ""}
      </p>
    </>
  );
}
