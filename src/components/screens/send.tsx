"use client";

import { networkFeeLabel } from "@/lib/fees";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { At, Bank, PaperPlaneTilt, ShieldWarning, UserCirclePlus, UsersThree, WarningCircle } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { Amount } from "@/components/glass/amount";
import { PillButton } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { ApproveSheet } from "@/components/pay/approve-sheet";
import { Keypad, amountToSen } from "@/components/pay/keypad";
import { SentReceipt } from "@/components/send/sent-receipt";
import { useContacts } from "@/components/screens/recipients";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useBalances, useJson, usePrices } from "@/lib/client/hooks";
import { base64ToBytes } from "@/lib/client/pay";
import { pollRecord, proofJson, releaseHoldQuietly, RequestError, useWalletProof } from "@/lib/client/wallet-proof";
import { checkHandle, normalizeHandle } from "@/lib/handles";
import { formatUnits, senToMyrcBase, senToUsdBase } from "@/lib/money";
import { EASE } from "@/lib/motion";
import { publicConfig } from "@/lib/config";
import { tokensFor, type TokenSymbol } from "@/lib/solana/tokens";
import { sendQuery } from "@/lib/send-link";
import { receiptPath, transferIdFor } from "@/lib/transfers/receipt";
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
  /** What the build set aside against today's limit (given back if the sheet closes unsigned). */
  holdId?: string;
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

function Chip({ tone, children }: { tone: "blue" | "neutral"; children: React.ReactNode }) {
  return (
    <span
      className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-bold"
      style={tone === "blue" ? { background: "var(--chip-blue-bg)", color: "var(--blue-text)" } : { background: "var(--chip-neutral-bg)" }}
    >
      {children}
    </span>
  );
}

/** "Send to": Splash users now; a Malaysian bank account by DuitNow later. */
function SendToChoice() {
  return (
    <section data-rise aria-labelledby="send-to-h" className="flex flex-col gap-2">
      <h2 id="send-to-h" className="px-1 text-[14px] font-semibold text-sub">
        Send to
      </h2>
      <GlassCard rise={false} className="px-4 py-1">
        <ul role="radiogroup" aria-labelledby="send-to-h">
          <li>
            <div role="radio" aria-checked="true" tabIndex={0} className="flex min-h-16 items-center gap-3 py-2.5">
              <Orb tone="blue" size="md">
                <PaperPlaneTilt size={20} weight="fill" />
              </Orb>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">Splashz user to Splashz user</span>
                <span className="block text-[13px] text-sub">{publicConfig.feesSponsored ? "No fees · arrives in seconds" : "No Splashz fee · arrives in seconds"}</span>
              </span>
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--teal-text)" }} />
            </div>
          </li>
          <li className="border-t border-line">
            <div role="radio" aria-checked="false" aria-disabled="true" className="flex min-h-16 items-center gap-3 py-2.5 opacity-70">
              <Orb tone="ink" size="md">
                <Bank size={20} weight="fill" />
              </Orb>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">Malaysian bank account</span>
                <span className="block text-[13px] text-sub">DuitNow · paid in RM by a licensed payments partner · fees shown first</span>
              </span>
              <Chip tone="neutral">Coming soon</Chip>
            </div>
          </li>
        </ul>
      </GlassCard>
    </section>
  );
}

export function SendScreen({
  initialTo = "",
  initialAmount = "",
  initialToken = null,
}: {
  initialTo?: string;
  /** Keypad string from `?rm=` ("50", "12.50"). */
  initialAmount?: string;
  initialToken?: TokenSymbol | null;
}) {
  const wallet = useSplashWallet();
  const getProof = useWalletProof();
  const address = wallet.authenticated ? wallet.address : null;
  const balances = useBalances(address);
  const prices = usePrices();
  const contacts = useContacts(address);

  const [to, setTo] = useState(() => normalizeHandle(initialTo));
  // A recipient picked on purpose (link, Recipients, an avatar) shows as a card with "Change".
  const [locked, setLocked] = useState(() => normalizeHandle(initialTo).length >= 3);
  const [lookup, setLookup] = useState<Lookup>({ state: "idle" });
  const [amount, setAmount] = useState(initialAmount);
  const tokens = tokensFor(publicConfig.cluster);
  const [picked, setPicked] = useState<TokenSymbol | null>(initialToken);
  const [built, setBuilt] = useState<Built | null>(null);
  const [sheet, setSheet] = useState(false);
  // Once the wallet has signed, the amount stays held even if the sheet closes.
  const [signed, setSigned] = useState(false);
  const [acked, setAcked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{
    signature: string;
    confirmed: boolean;
    transferId: string;
    amountSen: string;
  } | null>(null);

  // Resolve @handle as the person types (debounced).
  useEffect(() => {
    const h = normalizeHandle(to);
    if (h.length < 3) return;
    const ctrl = new AbortController();
    const t = window.setTimeout(async () => {
      setLookup({ state: "looking" });
      try {
        const r = await fetch(`/api/handles/${encodeURIComponent(h)}`, {
          signal: ctrl.signal,
        });
        const body = (await r.json()) as {
          handle?: string;
          address?: string;
          error?: string;
        };
        if (r.ok && body.handle && body.address)
          setLookup({
            state: "found",
            handle: body.handle,
            address: body.address,
          });
        else
          setLookup({
            state: "missing",
            reason: body.error ?? "No Splashz user with that handle.",
          });
      } catch {
        if (!ctrl.signal.aborted)
          setLookup({
            state: "missing",
            reason: "Couldn't check that handle.",
          });
      }
    }, 300);
    return () => {
      ctrl.abort();
      window.clearTimeout(t);
    };
  }, [to]);

  const held = useMemo(() => {
    const rows = balances.data?.tokens ?? [];
    return tokens.map((t) => ({
      ...t,
      base: BigInt(rows.find((r) => r.mint === t.mint)?.base ?? "0"),
    }));
  }, [balances.data, tokens]);
  // A prefilled token this network doesn't have falls back to the biggest balance.
  const symbol: TokenSymbol = picked && held.some((t) => t.symbol === picked) ? picked : (held.slice().sort((a, b) => (b.base > a.base ? 1 : -1))[0]?.symbol ?? "USDC");
  const token = held.find((t) => t.symbol === symbol) ?? held[0]!;

  const sen = amountToSen(amount);
  const rate = prices.data ? BigInt(symbol === "USDT" ? prices.data.myrPerUsdt : prices.data.myrPerUsdc) : null;
  const estBase = token.peg === "MYR" ? senToMyrcBase(sen, token.decimals) : rate && sen > 0n ? senToUsdBase(sen, rate, token.decimals) : null;
  const overBalance = estBase !== null && estBase > token.base;
  const isMe = lookup.state === "found" && lookup.address === address;
  const recipient = lookup.state === "found" && normalizeHandle(to) === lookup.handle && !isMe ? lookup : null;
  const canReview = Boolean(address && recipient && sen > 0n && !overBalance);
  const nicknameOf = (addr: string) => contacts.items?.find((c) => c.address === addr)?.nickname ?? null;

  async function review() {
    if (!address || !recipient) return;
    setError(null);
    setBusy(true);
    try {
      // The build holds the amount against your daily limit: the server checks it's your wallet.
      const b = await proofJson<Built>("/api/send/build", await getProof(), {
        from: address,
        to: recipient.handle,
        symbol,
        amountSen: sen.toString(),
      });
      setBuilt(b);
      setSigned(false);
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
    let signature: string;
    try {
      signature = await wallet.signAndSend(base64ToBytes(built.wire));
      setSigned(true);
    } catch (e) {
      // The wallet may fail after sending: don't promise no money moved.
      setError(e instanceof Error ? e.message : "The send didn't go through.");
      setBusy(false);
      setStatus(null);
      return;
    }
    try {
      setStatus("Checking on Solana…");
      const proof = await getProof();
      const r = await pollRecord(() =>
        proofJson<{
          status: string;
          reason?: string;
          transferId?: string;
          amountSen?: string | null;
        }>("/api/send/record", proof, {
          signature,
          from: address,
          to: built.to.handle,
          toAddress: built.to.address,
          symbol: built.symbol,
          amountBase: built.amountBase,
        }),
      );
      if (r.status === "rejected") throw new Error("The transaction didn't move the expected amount. Check Solscan before trying again.");
      const recorded = r as { transferId?: string; amountSen?: string | null };
      setSheet(false);
      setDone({
        signature,
        confirmed: r.status === "sent",
        transferId: recorded.transferId ?? transferIdFor(signature),
        amountSen: recorded.amountSen ?? built.amountSen,
      });
      balances.reload();
      contacts.reload();
    } catch (e) {
      setError(
        e instanceof RequestError
          ? `${e.message} Check Recent activity or Solscan before sending again.`
          : e instanceof Error
            ? e.message
            : "We couldn't confirm the send yet. Check Recent activity before sending again.",
      );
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
        <p className="text-[15px] text-sub">Send to any Splashz user by their @handle. It lands in about a second.</p>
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
      <SentReceipt
        className="pt-2"
        receipt={{
          id: done.transferId,
          txSig: done.signature,
          from: address,
          to: built.to.address,
          symbol: built.symbol,
          decimals: built.decimals,
          amountBase: built.amountBase,
          myrSen: done.amountSen,
          at: new Date().toISOString(),
        }}
        mine={{
          role: "sender",
          fromHandle: null,
          toHandle: built.to.handle,
          via: "send",
        }}
        confirmed={done.confirmed}
        shareUrl={done.confirmed ? receiptPath(done.transferId) : null}
      />
    );
  }

  const handleNow = normalizeHandle(to);
  const changeHref = `/recipients${sendQuery({ rmSen: sen > 0n ? sen : null, token: picked })}`;
  const nickname = recipient ? nicknameOf(recipient.address) : null;
  return (
    <>
      <HandleClaim address={address} />

      {locked && recipient ? (
        <section data-rise aria-labelledby="send-to-card" className="flex flex-col gap-2">
          <h2 id="send-to-card" className="px-1 text-[14px] font-semibold text-sub">
            To
          </h2>
          <GlassCard rise={false} className="flex min-h-[72px] items-center gap-3 p-3">
            <Avatar handle={recipient.handle} size="md" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-semibold">{nickname ?? `@${recipient.handle}`}</span>
              <span className="block truncate text-[13px] text-sub">
                {nickname ? `@${recipient.handle} · ` : ""}Splashz user · ··
                {recipient.address.slice(-4)}
              </span>
            </span>
            <Link href={changeHref} className="btn-secondary press inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold">
              <UsersThree size={16} weight="bold" aria-hidden="true" /> Change
            </Link>
          </GlassCard>
        </section>
      ) : (
        <>
          <div data-rise className="flex items-center gap-2">
            <label className="glass flex min-h-14 min-w-0 flex-1 items-center gap-2 px-4" style={{ borderRadius: 22 }}>
              <At size={20} className="text-sub" aria-hidden="true" />
              <input
                value={to}
                onChange={(e) => {
                  const v = normalizeHandle(e.target.value);
                  setTo(v);
                  setLocked(false);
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
                  >
                    <Chip tone="blue">Splashz user</Chip>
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
            <Link href={changeHref} aria-label="Choose from recipients" className="btn-secondary press grid h-14 w-14 shrink-0 place-items-center rounded-full">
              <UsersThree size={20} />
            </Link>
          </div>

          {contacts.items?.length ? (
            <ul data-rise className="flex gap-4 overflow-x-auto px-1 pb-1" aria-label="People you've sent to">
              {contacts.items.map((c) => {
                const active = recipient?.handle === c.handle;
                return (
                  <li key={c.address}>
                    <button
                      type="button"
                      onClick={() => {
                        setTo(c.handle);
                        setLocked(true);
                      }}
                      className="press flex w-16 flex-col items-center gap-1.5"
                      aria-pressed={active}
                      aria-label={c.nickname ? `${c.nickname}, @${c.handle}` : `@${c.handle}`}
                    >
                      <span className={cn("rounded-full p-0.5", active && "ring-2 ring-[var(--blue-text)]")}>
                        <Avatar handle={c.handle} />
                      </span>
                      <span className="max-w-full truncate text-[12px] font-semibold">{c.nickname ?? `@${c.handle}`}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </>
      )}

      <div data-rise className="flex flex-col items-center py-2 text-center">
        <motion.div key={amount === "" ? "zero" : "val"} initial={{ opacity: 0.6, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16, ease: EASE.signature }}>
          <Amount sen={sen} className={cn("text-[64px]", sen === 0n && "opacity-40")} />
        </motion.div>
        <p className={cn("text-[13px]", overBalance ? "font-semibold text-red" : "text-sub")}>
          {overBalance
            ? `More than your ${formatUnits(token.base, token.decimals, 2)} ${symbol}`
            : `≈ ${estBase !== null ? formatUnits(estBase, token.decimals, 2) : "–"} ${symbol} · ${formatUnits(token.base, token.decimals, 2)} ${symbol} available`}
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

      <SendToChoice />

      {error && !sheet ? (
        <p role="alert" className="flex items-center gap-2 px-1 text-[13px] font-semibold text-red">
          <WarningCircle size={16} weight="fill" /> {error}
        </p>
      ) : null}

      <div className="h-28" aria-hidden="true" />
      <div className="cta-dock fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[480px] px-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
        <PillButton size="lg" disabled={!canReview || busy} onClick={review}>
          {busy && !sheet ? "Preparing…" : "Review"}
        </PillButton>
      </div>

      {built ? (
        <ApproveSheet
          open={sheet}
          onClose={() => {
            if (!signed) releaseHoldQuietly(address, built.holdId);
            setSheet(false);
          }}
          title="Send"
          head={
            <>
              <Avatar handle={built.to.handle} size="md" />
              <div className="min-w-0">
                <p className="text-[17px] font-bold">@{built.to.handle}</p>
                <p className="text-[13px] text-sub">Splashz user · ··{built.to.address.slice(-4)}</p>
              </div>
            </>
          }
          amountSen={BigInt(built.amountSen)}
          summary={`${formatUnits(BigInt(built.amountBase), built.decimals, 2)} ${built.symbol} · lands in about a second`}
          rows={[
            { label: "To", value: `@${built.to.handle}` },
            {
              label: "Token",
              value: `${formatUnits(BigInt(built.amountBase), built.decimals, 2)} ${built.symbol}`,
            },
            { label: "Splashz fee", value: "None, Splashz to Splashz" },
            { label: "Network fee", value: networkFeeLabel() },
            ...(built.createsAccount
              ? [
                  {
                    label: "One-time setup",
                    value: `Opens their ${built.symbol} account (~0.002 SOL rent, yours)`,
                  },
                ]
              : []),
          ]}
          details={[
            { label: "Their wallet", value: built.to.address },
            { label: "Memo", value: "Splash send" },
            {
              label: "RM price",
              value: `CoinGecko, ${new Date(built.priceAsOf).toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit" })}`,
            },
          ]}
          notice={
            built.firstTime ? (
              <label
                className="flex items-start gap-3 rounded-2xl px-3 py-3 text-[13px]"
                style={{
                  background: "var(--chip-gold-bg)",
                  color: "var(--gold-text)",
                }}
              >
                <ShieldWarning size={20} weight="fill" className="mt-0.5 shrink-0" />
                <span className="flex-1">
                  <span className="block font-semibold">First time sending to @{built.to.handle}</span>
                  Check with them that their wallet ends in <span className="font-mono font-bold">{built.to.address.slice(-6)}</span>.
                </span>
                <input
                  type="checkbox"
                  checked={acked}
                  onChange={(e) => setAcked(e.target.checked)}
                  className="mt-1 h-5 w-5 accent-[var(--teal-text)]"
                  aria-label="I checked the address"
                />
              </label>
            ) : null
          }
          checks={
            built.firstTime
              ? {
                  ok: acked,
                  text: acked ? "Address checked" : "Tick the box once you've checked",
                }
              : { ok: true, text: `You've sent to @${built.to.handle} before` }
          }
          simulation={{
            ran: true,
            ok: built.simulation.ok,
            error: built.simulation.error,
          }}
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
