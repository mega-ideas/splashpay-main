"use client";

import { networkFeeLabel } from "@/lib/fees";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bank, CaretRight, ClipboardText, Coins, Money, Plus, ShieldCheck, ShieldWarning, WarningCircle } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { Amount } from "@/components/glass/amount";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { ApproveSheet } from "@/components/pay/approve-sheet";
import { SuccessTick } from "@/components/pay/success-tick";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useBalances, usePrices } from "@/lib/client/hooks";
import { base64ToBytes } from "@/lib/client/pay";
import { cachedWalletProof, pollRecord, proofJson, releaseHoldQuietly, RequestError, useWalletProof } from "@/lib/client/wallet-proof";
import { findLookalike, type KnownAddress } from "@/lib/lookalike";
import { AddressCompare, AddressText } from "@/components/pay/address-compare";
import { EXCHANGES, FIRST_SEND_CAP_SEN, checkCashOut, type ExchangeId } from "@/lib/cashout";
import { formatUnits, parseRinggit, senToMyrcBase, senToUsdBase } from "@/lib/money";
import { EASE } from "@/lib/motion";
import { publicConfig, solscanTx } from "@/lib/config";
import { tokenBySymbol, type TokenSymbol } from "@/lib/solana/tokens";
import { cn } from "@/lib/cn";

interface Account {
  id: string;
  exchange: ExchangeId;
  address: string;
  last4: string;
  memo: string | null;
  accepts: TokenSymbol[];
  firstSendDone: boolean;
}

interface Built {
  wire: string;
  /** What the build set aside against today's limit (given back if the sheet closes unsigned). */
  holdId?: string;
  simulation: { ok: boolean; error: string | null };
  account: Account;
  symbol: TokenSymbol;
  decimals: number;
  amountBase: string;
  amountSen: string;
  createsAccount: boolean;
}

const SIGNUP_URL = process.env.NEXT_PUBLIC_HATA_SIGNUP_URL || "";
const MAINNET = publicConfig.cluster === "mainnet-beta";

function senOf(input: string): bigint {
  try {
    return input ? parseRinggit(input) : 0n;
  } catch {
    return -1n;
  }
}

function AddressSheet({
  exchange,
  open,
  onClose,
  onSaved,
  existing,
  known,
}: {
  exchange: ExchangeId;
  open: boolean;
  onClose: () => void;
  onSaved: (a: Account) => void;
  existing: Account | null;
  /** Addresses this wallet already uses, to catch a lookalike as soon as it's pasted. */
  known: KnownAddress[];
}) {
  const ex = EXCHANGES[exchange];
  const getProof = useWalletProof();
  const [addr, setAddr] = useState(existing?.address ?? "");
  const [memo, setMemo] = useState(existing?.memo ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverLook, setServerLook] = useState<{ address: string; look: KnownAddress } | null>(null);
  const [ackedFor, setAckedFor] = useState<string | null>(null);
  const a = addr.trim();
  const valid = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
  // Checked here against the addresses on this screen, and by the server
  // against contacts too; either one asks for a tick before saving.
  const look = valid ? (findLookalike(a, known) ?? (serverLook?.address === a ? serverLook.look : null)) : null;
  const acked = ackedFor === a;

  async function paste() {
    try {
      const t = (await navigator.clipboard.readText()).trim();
      if (t) setAddr(t);
    } catch {
      setError("Couldn't read the clipboard. Long-press the box and paste.");
    }
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      // Changing where money is paid out needs a signature from the last 10 minutes.
      const proof = await getProof({ fresh: true });
      const r = await proofJson<{ account: Account }>("/api/cash-out/accounts", proof, {
        exchange,
        address: a,
        memo: memo.trim() || null,
        acknowledged: Boolean(look && acked),
      });
      onSaved(r.account);
      onClose();
    } catch (e) {
      const found = e instanceof RequestError && e.status === 409 ? (e.data.lookalike as KnownAddress | undefined) : undefined;
      if (found?.address && found.label) {
        setServerLook({ address: a, look: { address: found.address, label: found.label } });
        setError(null);
      } else {
        setError(e instanceof Error ? e.message : "Couldn't save that address.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={`My ${ex.name} deposit address`}>
      <p className="text-[14px] text-sub">
        In the {ex.name} app, open Deposit, pick {ex.accepts.join(" or ")} and choose the <strong className="text-ink">Solana</strong> network. Copy the address here.
      </p>
      <div className="glass mt-3 flex items-center gap-2 p-1.5 pl-4" style={{ borderRadius: 18 }}>
        <input
          value={addr}
          onChange={(e) => setAddr(e.target.value.trim())}
          placeholder="Solana deposit address"
          aria-label={`${ex.name} deposit address`}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="min-h-11 min-w-0 flex-1 bg-transparent font-mono text-[14px] outline-none"
        />
        <button type="button" onClick={paste} className="btn-secondary press flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold">
          <ClipboardText size={18} /> Paste
        </button>
      </div>
      <label className="mt-3 block">
        <span className="px-1 text-[13px] font-semibold text-sub">Memo or tag (only if {ex.name} shows one)</span>
        <input
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          maxLength={64}
          className="glass mt-1 min-h-12 w-full px-4 text-[15px] outline-none"
          style={{ borderRadius: 16 }}
          aria-label="Memo"
        />
      </label>
      {addr && !valid ? <p className="mt-2 px-1 text-[13px] text-red">That doesn&apos;t look like a Solana address.</p> : null}
      {look ? (
        <div className="mt-3 space-y-2.5">
          <p role="alert" className="flex items-start gap-2 rounded-2xl px-3.5 py-3 text-[14px]" style={{ background: "var(--chip-red-bg)", color: "var(--red-text)" }}>
            <ShieldWarning size={20} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              <strong>This looks like {look.label}, but it&apos;s a different address.</strong> Scammers make addresses with the same start or end and slip
              them into your history. Copy it again from the {ex.name} app&apos;s deposit screen.
            </span>
          </p>
          <AddressCompare candidate={a} candidateLabel="You pasted" known={look.address} knownLabel={look.label[0]!.toUpperCase() + look.label.slice(1)} />
          <label className="flex min-h-11 items-center gap-3 px-1 text-[14px] font-semibold">
            <input type="checkbox" checked={acked} onChange={(e) => setAckedFor(e.target.checked ? a : null)} className="h-5 w-5 shrink-0 accent-[var(--text)]" />
            I checked every character. It&apos;s my {ex.name} address.
          </label>
        </div>
      ) : valid ? (
        <div className="mt-3 px-1">
          <p className="text-[12px] font-semibold text-sub">Check it matches the {ex.name} app</p>
          <AddressText address={a} />
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 px-1 text-[13px] font-semibold text-red">
          {error}
        </p>
      ) : null}
      <p className="mt-3 flex items-start gap-2 px-1 text-[13px] text-sub">
        <ShieldCheck size={18} weight="fill" className="mt-0.5 shrink-0 text-green" />
        Your first send to a new address is capped at RM 20. {ex.name} does its own ID checks; Splashz sends it no ID data.
      </p>
      <PillButton size="lg" className="mt-4" disabled={!valid || busy || Boolean(look && !acked)} onClick={save}>
        {busy ? "Checking address…" : "Save address"}
      </PillButton>
    </Sheet>
  );
}

/**
 * Cash at MoneyGram (v7 CashOut). Not built: there is no MoneyGram flow in
 * Splash, so this is "Coming soon" whether or not MONEYGRAM_ENABLED is set.
 */
function MoneyGramRow({ flagOn }: { flagOn: boolean }) {
  return (
    <GlassCard data-rise className="flex min-h-[72px] items-center gap-3 p-3 opacity-80" aria-disabled="true" data-moneygram-flag={flagOn ? "on" : "off"}>
      <Orb tone="ink" size="lg">
        <Money size={24} weight="fill" />
      </Orb>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-bold">Cash at MoneyGram</span>
        <span className="block text-[13px] text-sub">Pick up cash with your ID</span>
      </span>
      <span className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "var(--chip-neutral-bg)" }}>
        Coming soon
      </span>
    </GlassCard>
  );
}

export function CashOutScreen({ moneygramFlag = false, initialRoute = "hata" }: { moneygramFlag?: boolean; initialRoute?: ExchangeId }) {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const balances = useBalances(address);
  const prices = usePrices();
  const getProof = useWalletProof();

  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [route, setRoute] = useState<ExchangeId>(initialRoute);
  const [editing, setEditing] = useState<ExchangeId | null>(null);
  const [amount, setAmount] = useState("20");
  const [picked, setPicked] = useState<TokenSymbol | null>(null);
  const [built, setBuilt] = useState<Built | null>(null);
  const [sheet, setSheet] = useState(false);
  // Once the wallet has signed, the amount stays held even if the sheet closes.
  const [signed, setSigned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ signature: string; confirmed: boolean; exchange: ExchangeId } | null>(null);

  async function unlock(prompt: boolean) {
    setUnlockError(null);
    try {
      const proof = prompt ? await getProof() : cachedWalletProof(address);
      if (!proof) return;
      const r = await proofJson<{ items: Account[] }>("/api/cash-out/accounts", proof);
      setAccounts(r.items);
    } catch (e) {
      setUnlockError(e instanceof Error ? e.message : "Couldn't load your saved addresses.");
    }
  }

  // Load saved addresses straight away if this tab already proved the wallet.
  useEffect(() => {
    if (!address || !MAINNET) return;
    const proof = cachedWalletProof(address);
    if (!proof) return;
    let live = true;
    proofJson<{ items: Account[] }>("/api/cash-out/accounts", proof)
      .then((r) => live && setAccounts(r.items))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [address]);

  const ex = EXCHANGES[route];
  const account = accounts?.find((a) => a.exchange === route) ?? null;
  const options = (account?.accepts.length ? account.accepts : ex.accepts).filter((s) => tokenBySymbol(publicConfig.cluster, s));
  const rows = balances.data?.tokens ?? [];
  const baseOf = (s: TokenSymbol) => BigInt(rows.find((r) => r.symbol === s)?.base ?? "0");
  const symbol: TokenSymbol = picked && options.includes(picked) ? picked : options.slice().sort((a, b) => (baseOf(b) > baseOf(a) ? 1 : -1))[0] ?? ex.accepts[0]!;
  const token = tokenBySymbol(publicConfig.cluster, symbol);

  const sen = senOf(amount);
  const rate = prices.data ? BigInt(symbol === "USDT" ? prices.data.myrPerUsdt : prices.data.myrPerUsdc) : null;
  const estBase = !token || sen <= 0n ? null : token.peg === "MYR" ? senToMyrcBase(sen, token.decimals) : rate ? senToUsdBase(sen, rate, token.decimals) : null;
  const available = token ? baseOf(symbol) : 0n;

  const rule = checkCashOut({
    cluster: publicConfig.cluster,
    exchange: route,
    symbol,
    amountSen: sen < 0n ? 0n : sen,
    firstSendDone: account?.firstSendDone ?? false,
    memo: account?.memo ?? null,
  });
  const problem =
    sen < 0n ? "Enter an amount like 20 or 20.50." : !rule.ok ? rule.reason : estBase !== null && estBase > available ? `More than your ${formatUnits(available, 6, 2)} ${symbol}.` : null;

  async function review() {
    if (!account) return;
    setBusy(true);
    setError(null);
    try {
      const proof = await getProof();
      const b = await proofJson<Built>("/api/cash-out/build", proof, { exchange: route, symbol, amountSen: sen.toString() });
      setBuilt(b);
      setSigned(false);
      setSheet(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't prepare the cash out.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!built) return;
    setBusy(true);
    setError(null);
    setStatus("Waiting for your approval…");
    let signature: string;
    try {
      signature = await wallet.signAndSend(base64ToBytes(built.wire));
    } catch (e) {
      // The wallet may fail after sending: don't promise no money moved.
      setError(e instanceof Error ? e.message : "The cash out didn't go through.");
      setBusy(false);
      setStatus(null);
      return;
    }
    setSigned(true);
    try {
      setStatus("Checking on Solana…");
      const proof = await getProof();
      const r = await pollRecord(() =>
        proofJson<{ status: string }>("/api/cash-out/record", proof, { exchange: route, signature, symbol: built.symbol, amountBase: built.amountBase }),
      );
      if (r.status === "rejected") throw new Error("The transaction didn't move the expected amount. Check Solscan before trying again.");
      setSheet(false);
      setDone({ signature, confirmed: r.status === "sent", exchange: route });
      balances.reload();
      void unlock(false);
    } catch (e) {
      const why = e instanceof Error ? e.message : "We couldn't confirm the cash out yet.";
      setError(`${why} Check Solscan before sending again.`);
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  if (done && built) {
    const dex = EXCHANGES[done.exchange];
    return (
      <div className="flex flex-col items-center gap-3 pt-6 text-center">
        <SuccessTick tone="violet" />
        <p className="mt-2 text-[16px] text-sub">{done.confirmed ? `Sent to ${dex.name}` : `Sent. Still confirming on Solana…`}</p>
        <Amount sen={BigInt(built.amountSen)} className="text-[52px]" countUp />
        <p className="text-[14px] text-sub">
          {formatUnits(BigInt(built.amountBase), built.decimals, 2)} {built.symbol} to My {dex.name} ··{built.account.last4}
        </p>
        <a href={solscanTx(done.signature)} target="_blank" rel="noreferrer" className="text-[15px] font-semibold text-teal underline-offset-2 hover:underline">
          View on Solscan
        </a>
        <GlassCard className="mt-3 w-full p-4 text-left text-[15px]">{dex.next}</GlassCard>
        <PillLink href="/" size="lg" className="mt-4">
          Done
        </PillLink>
      </div>
    );
  }

  return (
    <>
      {!MAINNET ? (
        <GlassCard data-rise className="flex items-start gap-3 p-4" style={{ background: "var(--chip-gold-bg)" }}>
          <WarningCircle size={22} weight="fill" className="mt-0.5 shrink-0 text-gold" />
          <p className="text-[14px]">
            <strong>Mainnet only.</strong> Hata and BLOX don&apos;t take devnet tokens, so cash out is switched off in judge mode. Everything below is the real screen.
          </p>
        </GlassCard>
      ) : null}

      <MoneyGramRow flagOn={moneygramFlag} />

      <GlassCard data-rise strong className="flex flex-col items-center px-4 py-5 text-center">
        <label htmlFor="cashout-amount" className="text-[14px] text-sub">
          Amount
        </label>
        <div className="flex items-baseline justify-center">
          <span className="amount mr-2 text-[44px]">RM</span>
          <input
            id="cashout-amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
            inputMode="decimal"
            className="amount w-[5.5ch] bg-transparent text-[56px] outline-none"
            style={{ width: `${Math.max(2, amount.length + 0.5)}ch` }}
          />
        </div>
        <p className="text-[13px] text-sub">
          {estBase !== null ? `${formatUnits(estBase, token?.decimals ?? 6, 2)} ${symbol} from your wallet` : symbol} · {formatUnits(available, token?.decimals ?? 6, 2)} available
        </p>
        {options.length > 1 ? (
          <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Token">
            {options.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={s === symbol}
                onClick={() => setPicked(s)}
                className={cn("min-h-11 rounded-full px-4 text-[13px] font-semibold", s === symbol ? "btn-primary" : "btn-secondary")}
              >
                {s}
              </button>
            ))}
          </div>
        ) : null}
      </GlassCard>

      <p data-rise className="px-1 text-[14px] font-semibold text-sub">
        Where to
      </p>
      <GlassCard data-rise className="px-4 py-1">
        <ul role="radiogroup" aria-label="Cash out route">
          {(["hata", "blox"] as const).map((id) => {
            const e = EXCHANGES[id];
            const saved = accounts?.find((a) => a.exchange === id) ?? null;
            const active = route === id;
            return (
              <li key={id} className="border-b border-line">
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setRoute(id);
                    setPicked(null);
                  }}
                  className="press flex min-h-[72px] w-full items-center gap-3 py-3 text-left"
                >
                  <Orb tone="gold" size="lg">
                    {id === "hata" ? <Bank size={24} weight="fill" /> : <Coins size={24} weight="fill" />}
                  </Orb>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] font-bold">My {e.name}</span>
                    <span className="block text-[13px] text-sub">
                      {saved ? `Saved · ··${saved.last4} · ${e.routeNote}` : accounts ? `Add your deposit address · ${e.routeNote}` : e.routeNote}
                    </span>
                  </span>
                  {id === "hata" ? (
                    <span className="rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "var(--chip-green-bg)", color: "var(--green-text)" }}>
                      Cheapest
                    </span>
                  ) : (
                    <CaretRight size={18} className="text-sub" />
                  )}
                  <motion.span
                    initial={false}
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full"
                    animate={{ scale: active ? 1 : 0, opacity: active ? 1 : 0 }}
                    transition={{ duration: 0.16, ease: EASE.signature }}
                    style={{ background: "var(--teal-text)" }}
                  />
                </button>
              </li>
            );
          })}
          <li>
            <div className="flex min-h-[72px] items-center gap-3 py-3 opacity-70" aria-disabled="true">
              <Orb tone="ink" size="lg">
                <Bank size={24} weight="fill" />
              </Orb>
              <span className="flex-1">
                <span className="block text-[17px] font-bold">Straight to my bank</span>
                <span className="block text-[13px] text-sub">BLOX cash-out · 1.1% fee</span>
              </span>
              <span className="rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "var(--chip-neutral-bg)" }}>
                Soon
              </span>
            </div>
          </li>
        </ul>
      </GlassCard>

      <GlassCard data-rise className="flex items-start gap-3 p-4">
        <ShieldCheck size={20} weight="fill" className="mt-0.5 shrink-0 text-teal" />
        <p className="text-[14px]">
          You send to your own {ex.name} account. Then {ex.next.charAt(0).toLowerCase() + ex.next.slice(1)} First send is capped at RM {String(FIRST_SEND_CAP_SEN / 100n)}.{route === "hata" ? " Hata trading fee 0–0.4%." : ""}
        </p>
      </GlassCard>

      {route === "hata" && SIGNUP_URL ? (
        <a data-rise href={SIGNUP_URL} target="_blank" rel="noreferrer" className="px-1 text-[14px] font-semibold text-teal underline-offset-2 hover:underline">
          No Hata account? Sign up with Hata
        </a>
      ) : null}

      <AnimatePresence>
        {(problem && sen !== 0n && accounts) || error || unlockError ? (
          <motion.p
            role="alert"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-start gap-2 px-1 text-[13px] font-semibold text-red"
          >
            <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" /> {error ?? unlockError ?? problem}
          </motion.p>
        ) : null}
      </AnimatePresence>

      <div className="h-28" aria-hidden="true" />
      <div className="cta-dock fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[480px] px-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
        {!address ? (
          wallet.configured ? (
            <PillButton size="lg" onClick={wallet.login}>
              Sign in to cash out
            </PillButton>
          ) : (
            <PillButton size="lg" disabled>
              Sign-in isn&apos;t set up here
            </PillButton>
          )
        ) : !MAINNET ? (
          <PillButton size="lg" disabled>
            Mainnet only
          </PillButton>
        ) : accounts === null ? (
          <PillButton size="lg" onClick={() => unlock(true)}>
            Confirm it&apos;s you to continue
          </PillButton>
        ) : !account ? (
          <PillButton size="lg" onClick={() => setEditing(route)}>
            <Plus size={20} weight="bold" /> Add my {ex.name} address
          </PillButton>
        ) : (
          <PillButton size="lg" disabled={Boolean(problem) || sen <= 0n || busy} onClick={review}>
            {busy && !sheet ? "Preparing…" : `Send to my ${ex.name}`}
          </PillButton>
        )}
      </div>

      {account && MAINNET ? (
        <button type="button" onClick={() => setEditing(route)} className="-mt-16 mb-12 min-h-11 self-start px-1 text-[13px] font-semibold text-sub underline-offset-2 hover:underline">
          Change my {ex.name} address
        </button>
      ) : null}

      {editing ? (
        <AddressSheet
          key={editing}
          exchange={editing}
          open
          existing={accounts?.find((a) => a.exchange === editing) ?? null}
          known={[
            ...(address ? [{ address, label: "your Splashz wallet" }] : []),
            ...(accounts ?? []).map((a) => ({ address: a.address, label: `your saved ${EXCHANGES[a.exchange].name} address` })),
          ]}
          onClose={() => setEditing(null)}
          onSaved={(a) => setAccounts((prev) => [...(prev ?? []).filter((x) => x.exchange !== a.exchange), a])}
        />
      ) : null}

      {built ? (
        <ApproveSheet
          open={sheet}
          onClose={() => {
            if (!signed) releaseHoldQuietly(address, built.holdId);
            setSheet(false);
          }}
          title="Cash out"
          head={
            <>
              <Orb tone="gold" size="md">
                <Bank size={20} weight="fill" />
              </Orb>
              <div>
                <p className="text-[17px] font-bold">
                  My {EXCHANGES[built.account.exchange].name} ··{built.account.last4}
                </p>
                <p className="text-[13px] text-sub">Your own account · Solana</p>
              </div>
            </>
          }
          amountSen={BigInt(built.amountSen)}
          summary={`${formatUnits(BigInt(built.amountBase), built.decimals, 2)} ${built.symbol} from your wallet`}
          rows={[
            { label: "To", value: `My ${EXCHANGES[built.account.exchange].name} ··${built.account.last4}` },
            { label: "Token", value: `${formatUnits(BigInt(built.amountBase), built.decimals, 2)} ${built.symbol}` },
            { label: "Network", value: "Solana" },
            { label: "Network fee", value: networkFeeLabel() },
            ...(built.account.memo ? [{ label: "Memo", value: built.account.memo }] : []),
            ...(built.createsAccount ? [{ label: "One-time setup", value: "Opens the deposit account (~0.002 SOL rent, yours)" }] : []),
          ]}
          details={[{ label: "Deposit address", value: built.account.address }]}
          checks={{
            ok: true,
            text: built.account.firstSendDone ? `Your saved ${EXCHANGES[built.account.exchange].name} address` : "First send to this address · capped at RM 20",
          }}
          simulation={{ ran: true, ok: built.simulation.ok, error: built.simulation.error }}
          confirmLabel={`Send to my ${EXCHANGES[built.account.exchange].name}`}
          onConfirm={confirm}
          busy={busy}
          status={status}
          error={error}
        />
      ) : null}
    </>
  );
}
