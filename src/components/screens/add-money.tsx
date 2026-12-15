"use client";

import { networkFeeLabel } from "@/lib/fees";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDown,
  ArrowsLeftRight,
  Bank,
  CaretRight,
  Check,
  Coins,
  Copy,
  ShieldCheck,
  QrCode,
  Sparkle,
  UsersThree,
  Wallet,
  WarningCircle,
} from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { ZekeArt } from "@/components/zeke/zeke-art";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { ApproveSheet } from "@/components/pay/approve-sheet";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { CardTopUp } from "@/components/add/card-topup";
import { postJson, useJson } from "@/lib/client/hooks";
import { arrivedAt, buildTooOldToSign, STALE_BUILD_MESSAGE } from "@/lib/client/tx-errors";
import { proofJson, useWalletProof } from "@/lib/client/wallet-proof";
import { base64ToBytes, waitForSignature } from "@/lib/client/pay";
import { formatRinggit, formatUnits } from "@/lib/money";
import { publicConfig, solscanTx } from "@/lib/config";
import { tokensFor } from "@/lib/solana/tokens";
import { EASE } from "@/lib/motion";
import { cn } from "@/lib/cn";
import type { DepositView } from "@/server/deposits";
import type { BuiltConvert, ConvertOffer } from "@/server/convert";
import type { Declarable, DepositState } from "@/lib/deposits/status";
import { ArtHero } from "@/components/blueprint/blueprint-art";

// Add money (spec 5.3): your own address, recent deposits and their check,
// "Convert to USDC?" for other tokens, and the ways in. The money is in the
// user's own wallet the moment it lands; the check only decides what Splash
// itself will do with it.

const SIGNUP_URL = process.env.NEXT_PUBLIC_HATA_SIGNUP_URL || "";
const MAINNET = publicConfig.cluster === "mainnet-beta";

interface DepositsResponse {
  items: DepositView[];
  scanError: string | null;
  checkWindowMs: number;
  screening: string;
}

interface ConvertResponse {
  available: boolean;
  reason: string | null;
  offers: ConvertOffer[];
}

/** Token amount with up to 4 places and no trailing zeros ("50 EXT", "0.125 EXT"). */
function tokenAmount(base: string, decimals: number): string {
  const s = formatUnits(BigInt(base), decimals, 4);
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit" });

const STATE: Record<DepositState, { label: string; tone: OrbTone; bg: string; fg: string }> = {
  checking: { label: "Checking", tone: "gold", bg: "var(--chip-gold-bg)", fg: "var(--gold-text)" },
  "still-checking": { label: "Still checking", tone: "gold", bg: "var(--chip-gold-bg)", fg: "var(--gold-text)" },
  ready: { label: "Ready", tone: "green", bg: "var(--chip-green-bg)", fg: "var(--green-text)" },
  rejected: { label: "Not accepted", tone: "red", bg: "var(--chip-red-bg)", fg: "var(--red-text)" },
};

const SOURCES: Array<{ kind: Declarable; label: string }> = [
  { kind: "exchange:hata", label: "My Hata" },
  { kind: "exchange:blox", label: "My BLOX" },
  { kind: "exchange:other", label: "Another exchange" },
];

function useCopy() {
  const [copied, setCopied] = useState(false);
  async function copy(text: string) {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }
  return { copied, copy };
}

function CopyButton({ text, label = "Copy address" }: { text: string; label?: string }) {
  const { copied, copy } = useCopy();
  return (
    <PillButton variant="secondary" onClick={() => copy(text)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={copied ? "y" : "n"}
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.5, opacity: 0 }}
          transition={{ duration: 0.16, ease: EASE.signature }}
          className="grid place-items-center"
        >
          {copied ? <Check size={18} weight="bold" /> : <Copy size={18} />}
        </motion.span>
      </AnimatePresence>
      {copied ? "Copied" : label}
    </PillButton>
  );
}

function AddressCard({ address }: { address: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toString(address, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0B0F17", light: "#ffffff" } })
      .then(setSvg)
      .catch(() => setSvg(null));
  }, [address]);
  const symbols = tokensFor(publicConfig.cluster).map((t) => t.symbol).join(", ");
  return (
    <GlassCard strong className="flex items-center gap-4 p-4">
      <div
        className="w-[112px] shrink-0 overflow-hidden rounded-2xl bg-white p-2"
        role="img"
        aria-label="QR code of your Solana address"
        dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
      />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] text-sub">Your Splashz wallet</p>
        <p className="tabular mt-0.5 break-all font-mono text-[13px] leading-snug">{address}</p>
        <p className="mt-1 text-[12px] text-sub">
          {symbols} on Solana{MAINNET ? "" : " devnet"} only
        </p>
        <div className="mt-2">
          <CopyButton text={address} />
        </div>
      </div>
    </GlassCard>
  );
}

function StateChip({ state }: { state: DepositState }) {
  const s = STATE[state];
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={state}
        initial={{ opacity: 0, scale: 0.85 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.85 }}
        transition={{ duration: 0.2, ease: EASE.signature }}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-bold"
        style={{ background: s.bg, color: s.fg }}
      >
        {state === "checking" || state === "still-checking" ? (
          <span className="relative grid h-2 w-2 place-items-center" aria-hidden="true">
            <span className="dot-breathe absolute h-2 w-2 rounded-full" style={{ background: s.fg }} />
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.fg }} />
          </span>
        ) : null}
        {s.label}
      </motion.span>
    </AnimatePresence>
  );
}

function depositAmount(d: DepositView) {
  return d.sen !== null ? formatRinggit(BigInt(d.sen)) : `${formatUnits(BigInt(d.amountBase), d.decimals, 2)} ${d.symbol}`;
}

function DepositRow({ d, first, onDeclared }: { d: DepositView; first: boolean; onDeclared: () => void }) {
  const getProof = useWalletProof();
  const [busy, setBusy] = useState<Declarable | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function declare(kind: Declarable) {
    setBusy(kind);
    setError(null);
    try {
      const proof = await getProof();
      await proofJson(`/api/deposits/${d.id}/source`, proof, { kind });
      onDeclared();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save that.");
    } finally {
      setBusy(null);
    }
  }

  const waiting = d.state === "checking" || d.state === "still-checking";
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: EASE.enter }}
      className={cn("py-3", !first && "border-t border-line")}
      aria-label={`${depositAmount(d)} ${d.symbol}, ${STATE[d.state].label}`}
    >
      <div className="flex items-center gap-3">
        <Orb tone={STATE[d.state].tone} size="md">
          {d.state === "rejected" ? <WarningCircle size={20} weight="fill" /> : <ArrowDown size={20} weight="bold" />}
        </Orb>
        <a href={solscanTx(d.txSig)} target="_blank" rel="noreferrer" className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-semibold">
            +{depositAmount(d)}
            {d.sen !== null ? <span className="text-[13px] font-normal text-sub"> · {d.symbol}</span> : null}
          </p>
          <p className="text-[13px] text-sub">
            {d.from ? `From ··${d.from}` : "Deposit"} · {time(d.at)}
          </p>
        </a>
        <StateChip state={d.state} />
      </div>

      {waiting && !d.needsSource ? (
        <p className="mt-2 pl-[56px] text-[13px] text-sub">
          {d.state === "checking"
            ? "It's in your wallet. Splashz can use it once the check is done (about 5 minutes)."
            : "The check is taking longer than usual. It's still in your wallet; Splashz keeps trying."}
        </p>
      ) : null}

      {d.state === "rejected" ? (
        <p className="mt-2 pl-[56px] text-[13px] text-sub">
          Splashz can&apos;t use this deposit in Splashz. It&apos;s still in your own wallet. Appeals need documents; there are no automatic refunds.
        </p>
      ) : null}

      {d.needsSource && d.state !== "rejected" ? (
        <div className="mt-2 pl-[56px]">
          <p className="text-[13px] font-semibold">Where did this come from?</p>
          <p className="text-[12px] text-sub">It&apos;s in your wallet now. Splashz uses it once it knows the source and the check is clear.</p>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Where this deposit came from">
            {SOURCES.map((s) => (
              <button
                key={s.kind}
                type="button"
                disabled={busy !== null}
                onClick={() => declare(s.kind)}
                className="press min-h-11 rounded-full px-3.5 text-[13px] font-semibold disabled:opacity-45"
                style={{ background: "var(--chip-neutral-bg)" }}
              >
                {busy === s.kind ? "Saving…" : s.label}
              </button>
            ))}
            <Link href="/add/link" className="press inline-flex min-h-11 items-center rounded-full px-3.5 text-[13px] font-semibold" style={{ background: "var(--chip-blue-bg)", color: "var(--blue-text)" }}>
              My own wallet
            </Link>
          </div>
          {error ? (
            <p role="alert" className="mt-1.5 text-[13px] font-semibold text-red">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </motion.li>
  );
}

function Deposits({ address }: { address: string }) {
  // Every 10 s while the screen is open; the server scans at most every 15 s.
  const { data, error, reload } = useJson<DepositsResponse>(`/api/deposits?owner=${address}`, { refreshMs: 10_000 });
  const items = data?.items ?? [];

  return (
    <section data-rise aria-labelledby="deposits-h">
      <h2 id="deposits-h" className="mb-2 px-1 text-[13px] font-semibold text-sub">
        Recent deposits
      </h2>
      <GlassCard rise={false} className="px-4 py-1">
        {error && !data ? (
          <p className="py-4 text-[14px] text-red">Couldn&apos;t load deposits. {error}</p>
        ) : !data ? (
          <div className="my-3 h-11 animate-pulse rounded-2xl" style={{ background: "var(--chip-neutral-bg)" }} />
        ) : items.length === 0 ? (
          <div className="flex items-center gap-3 py-4">
            <ZekeArt name="zeke-coin" width={72} className="shrink-0" />
            <p className="text-[14px] text-sub">Nothing yet. Money you add shows here within seconds of landing.</p>
          </div>
        ) : (
          <ul>
            <AnimatePresence initial={false}>
              {items.slice(0, 6).map((d, i) => (
                <DepositRow key={d.id} d={d} first={i === 0} onDeclared={reload} />
              ))}
            </AnimatePresence>
          </ul>
        )}
        {data?.scanError ? <p className="pb-3 text-[12px] text-sub">{data.scanError}</p> : null}
      </GlassCard>
    </section>
  );
}

function CoinBadge({ offer }: { offer: ConvertOffer }) {
  if (offer.imageUrl) {
    return <Image src={offer.imageUrl} alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-full" />;
  }
  return (
    <Orb tone="ink" size="md">
      <Coins size={20} weight="fill" />
    </Orb>
  );
}

function Convert({ address }: { address: string }) {
  const wallet = useSplashWallet();
  const { data, reload } = useJson<ConvertResponse>(`/api/convert?owner=${address}`, { refreshMs: 60_000 });
  const [building, setBuilding] = useState<string | null>(null);
  const [built, setBuilt] = useState<BuiltConvert | null>(null);
  // When that build arrived, on this device's clock. Checked before signing:
  // the blockhash inside it is only good for about a minute.
  const [builtAt, setBuiltAt] = useState<number | null>(null);
  const [offer, setOffer] = useState<ConvertOffer | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ symbol: string; signature: string; confirmed: boolean } | null>(null);

  const offers = data?.offers ?? [];
  if (!data?.available || (offers.length === 0 && !done)) return null;

  async function review(o: ConvertOffer) {
    setBuilding(o.mint);
    setError(null);
    try {
      const b = await postJson<BuiltConvert>("/api/convert/build", { owner: address, mint: o.mint });
      setOffer(o);
      setBuilt(b);
      setBuiltAt(arrivedAt());
      setOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't prepare that.");
    } finally {
      setBuilding(null);
    }
  }

  async function confirm() {
    if (!built) return;
    // Never hand the wallet a transaction the network will refuse. Past the
    // window it fails as "Something went wrong" over a retry button that
    // re-sends the same dead transaction, and our own Cancel is disabled by
    // then because a payment is in flight. Stopping here, before `busy`, is
    // what keeps this sheet answerable.
    if (buildTooOldToSign(builtAt, arrivedAt())) {
      setError(STALE_BUILD_MESSAGE);
      return;
    }
    setBusy(true);
    setError(null);
    setStatus("Waiting for your approval…");
    try {
      const signature = await wallet.signAndSend(base64ToBytes(built.wire));
      setStatus("Checking on Solana…");
      const result = await waitForSignature(signature);
      if (result === "failed") throw new Error("Solana rejected the swap. Nothing was sent.");
      setOpen(false);
      setDone({ symbol: built.symbol ?? "token", signature, confirmed: result === "confirmed" });
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't go through. Nothing was sent.");
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  const usdc = (b: string) => formatUnits(BigInt(b), 6, 2);
  return (
    <section data-rise aria-labelledby="convert-h">
      <h2 id="convert-h" className="mb-2 px-1 text-[13px] font-semibold text-sub">
        Convert to USDC?
      </h2>
      {done ? (
        <GlassCard rise={false} className="mb-2 flex items-center gap-3 p-4" style={{ background: "var(--chip-green-bg)" }}>
          <Sparkle size={22} weight="fill" className="shrink-0 text-green" />
          <p className="flex-1 text-[14px]">
            <strong>Converted {done.symbol} to USDC</strong>
            {done.confirmed ? "" : " · still confirming"}
          </p>
          <a href={solscanTx(done.signature)} target="_blank" rel="noreferrer" className="text-[13px] font-semibold text-teal">
            Solscan
          </a>
        </GlassCard>
      ) : null}
      {offers.length ? (
        <GlassCard rise={false} className="px-4 py-1">
          <ul>
            {offers.map((o, i) => (
              <li key={o.mint} className={cn("flex items-center gap-3 py-3", i > 0 && "border-t border-line")}>
                <CoinBadge offer={o} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-semibold">
                    {tokenAmount(o.amountBase, o.decimals)} {o.symbol ?? "token"}
                  </p>
                  <p className="truncate text-[13px] text-sub">
                    ≈ {formatRinggit(BigInt(o.sen))} · {o.name ?? "Priced by CoinGecko"}
                  </p>
                </div>
                {o.state === "ready" ? (
                  <PillButton onClick={() => review(o)} disabled={building !== null} aria-label={`Convert ${o.symbol ?? "token"} to USDC`}>
                    {building === o.mint ? "…" : "Convert"}
                  </PillButton>
                ) : (
                  <StateChip state={o.state === "rejected" ? "rejected" : "checking"} />
                )}
              </li>
            ))}
          </ul>
          <p className="pb-3 text-[12px] text-sub">Only tokens with real trading are shown. Price data by CoinGecko · swap by Jupiter · USDC lands in your own wallet.</p>
        </GlassCard>
      ) : null}
      {error && !open ? (
        <p role="alert" className="mt-1.5 px-1 text-[13px] font-semibold text-red">
          {error}
        </p>
      ) : null}

      {built && offer ? (
        <ApproveSheet
          open={open}
          onClose={() => setOpen(false)}
          title="Convert to USDC"
          head={
            <>
              <CoinBadge offer={offer} />
              <div>
                <p className="text-[17px] font-bold">
                  {offer.symbol ?? "Token"} → USDC
                </p>
                <p className="text-[13px] text-sub">Jupiter swap · into your own wallet</p>
              </div>
            </>
          }
          amountSen={BigInt(built.sen)}
          summary={`${tokenAmount(built.inBase, built.decimals)} ${built.symbol ?? "token"} → about ${usdc(built.outBase)} USDC`}
          rows={[
            { label: "You get at least", value: `${usdc(built.minOutBase)} USDC` },
            { label: "To", value: "Your own USDC account" },
            { label: "Route", value: built.route },
            { label: "Network fee", value: networkFeeLabel() },
          ]}
          details={[
            { label: "Token", value: built.mint },
            { label: "Price check", value: "Within 3% of CoinGecko" },
          ]}
          checks={{ ok: true, text: "Price and liquidity checked" }}
          simulation={{ ran: true, ok: built.simulation.ok, error: built.simulation.error }}
          confirmLabel="Convert to USDC"
          onConfirm={confirm}
          busy={busy}
          status={status}
          error={error}
        />
      ) : null}
    </section>
  );
}

export type Guide = "hata" | "blox" | null;

function GuideSheet({ guide, onClose, address }: { guide: Guide; onClose: () => void; address: string }) {
  const hata = guide === "hata";
  const steps = hata
    ? [
        "In Hata, choose Withdraw, then USDC or USDT.",
        "Pick the Solana network. Other networks won't arrive.",
        "Paste your Splashz address below and send.",
        "When it lands, tap “My Hata” on the deposit so Splashz knows where it came from.",
      ]
    : [
        "In BLOX, buy MYRC with ringgit.",
        "Withdraw MYRC on the Solana network to your Splashz address below.",
        "When it lands, tap “My BLOX” on the deposit so Splashz knows where it came from.",
      ];
  return (
    <Sheet open={guide !== null} onClose={onClose} title={hata ? "Add from Hata" : "MYRC from BLOX"}>
      <div className="flex items-center gap-3">
        <Orb tone="gold" size="md">
          {hata ? <Bank size={20} weight="fill" /> : <Coins size={20} weight="fill" />}
        </Orb>
        <div>
          <p className="text-[17px] font-bold">{hata ? "Add from Hata" : "MYRC from BLOX"}</p>
          <p className="text-[13px] text-sub">You do this in the {hata ? "Hata" : "BLOX"} app. Splashz doesn&apos;t connect to it.</p>
        </div>
      </div>
      {!MAINNET ? (
        <p className="mt-3 rounded-2xl px-3 py-2 text-[13px]" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
          This is a devnet build. Exchanges only send mainnet tokens, so use the mainnet app for this.
        </p>
      ) : null}
      <ol className="mt-4 flex flex-col gap-3">
        {steps.map((s, i) => (
          <li key={s} className="flex gap-3 text-[15px]">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-bold" style={{ background: "var(--chip-neutral-bg)" }}>
              {i + 1}
            </span>
            <span className="pt-0.5">{s}</span>
          </li>
        ))}
      </ol>
      <div className="mt-4 rounded-2xl p-3" style={{ background: "var(--chip-neutral-bg)" }}>
        <p className="text-[12px] text-sub">Your Splashz address</p>
        <p className="tabular break-all font-mono text-[13px]">{address}</p>
        <div className="mt-2">
          <CopyButton text={address} />
        </div>
      </div>
      {hata && SIGNUP_URL ? (
        <a href={SIGNUP_URL} target="_blank" rel="noreferrer" className="btn-secondary press mt-3 flex min-h-11 items-center justify-center rounded-full text-[15px] font-semibold">
          No Hata account? Sign up
        </a>
      ) : null}
      <PillButton variant="ghost" className="mt-2 w-full" onClick={onClose}>
        Done
      </PillButton>
    </Sheet>
  );
}

function Ways({ onGuide, handle }: { onGuide: (g: Exclude<Guide, null>) => void; handle: string | null }) {
  const row = "press flex min-h-[68px] w-full items-center gap-3 py-3 text-left";
  const text = (title: string, sub: string) => (
    <span className="min-w-0 flex-1">
      <span className="block text-[16px] font-semibold">{title}</span>
      <span className="block truncate text-[13px] text-sub">{sub}</span>
    </span>
  );
  return (
    <section data-rise aria-labelledby="ways-h">
      <h2 id="ways-h" className="mb-2 px-1 text-[13px] font-semibold text-sub">
        Ways to add
      </h2>
      <GlassCard rise={false} className="px-4">
        <ul>
          <li>
            <button type="button" className={row} onClick={() => onGuide("hata")}>
              <Orb tone="gold" size="md">
                <Bank size={20} weight="fill" />
              </Orb>
              {text("From Hata", "Withdraw USDC or USDT on Solana")}
              <span className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "var(--chip-green-bg)", color: "var(--green-text)" }}>
                Easiest
              </span>
              <CaretRight size={18} className="text-sub" />
            </button>
          </li>
          <li className="border-t border-line">
            <button type="button" className={row} onClick={() => onGuide("blox")}>
              <Orb tone="gold" size="md">
                <Coins size={20} weight="fill" />
              </Orb>
              {text("MYRC from BLOX", "Guide · send MYRC on Solana")}
              <CaretRight size={18} className="text-sub" />
            </button>
          </li>
          <li className="border-t border-line">
            <Link href="/add/link" className={row}>
              <Orb tone="violet" size="md">
                <Wallet size={20} weight="fill" />
              </Orb>
              {text("From my own wallet", "Link Phantom once, then send from it")}
              <CaretRight size={18} className="text-sub" />
            </Link>
          </li>
          <li className="border-t border-line">
            <Link href="/receive" className={row}>
              <Orb tone="blue" size="md">
                <UsersThree size={20} weight="fill" />
              </Orb>
              {text("From a friend", handle ? `They send to @${handle}` : "Share your address or @handle")}
              <CaretRight size={18} className="text-sub" />
            </Link>
          </li>
          {/* With card top-up on, the live card section above is the way; off, nothing is listed (round 1). */}
        </ul>
      </GlassCard>
    </section>
  );
}

/** What happens to every deposit before Splash uses it (D19). */
function CheckedFirst() {
  const points = [
    "Only wallets you linked count as yours",
    "Spam tokens are ignored, never swapped",
    "Solana only: other networks won't arrive",
  ];
  return (
    <section aria-labelledby="checked-h">
      <GlassCard rise={false} className="p-4">
        <div className="flex items-center gap-3">
          <Orb tone="teal" size="md">
            <ShieldCheck size={20} weight="fill" />
          </Orb>
          <div className="min-w-0 flex-1">
            <h2 id="checked-h" className="text-[16px] font-semibold">
              Every deposit is checked first
            </h2>
            <p className="text-[13px] text-sub">Where it came from, against the US Treasury sanctions list · up to about 5 minutes</p>
          </div>
        </div>
        <ul className="mt-3 flex flex-col gap-2 text-[14px]">
          {points.map((p) => (
            <li key={p} className="flex items-start gap-2">
              <Check size={16} weight="bold" className="mt-0.5 shrink-0 text-teal" aria-hidden="true" />
              {p}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[13px] text-sub">
          <b className="text-ink">Splashz never holds your money.</b> What you add lands in your own wallet straight away; the check only decides when Splashz uses it.
        </p>
      </GlassCard>
    </section>
  );
}

export function AddMoney({ initialGuide = null }: { initialGuide?: Guide }) {
  const wallet = useSplashWallet();
  const [guide, setGuide] = useState<Guide>(initialGuide);
  const address = wallet.authenticated ? wallet.address : null;
  const me = useJson<{ handle: string | null }>(address ? `/api/me?wallet=${address}` : null);

  if (!address) {
    return (
      <GlassCard strong className="p-5">
        <ArtHero name="add-money" className="mb-3" />
        <p className="text-[17px] font-semibold">Sign in to add money</p>
        <p className="mt-1 text-[14px] text-sub">Money you add goes to your own wallet. Splashz never holds your money.</p>
        {wallet.configured ? (
          <PillButton className="mt-3" onClick={wallet.login}>
            Sign in
          </PillButton>
        ) : (
          <p className="mt-3 rounded-2xl px-3 py-2 text-[13px]" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
            Sign-in isn&apos;t available right now. Try again in a few minutes.
          </p>
        )}
      </GlassCard>
    );
  }

  return (
    <>
      <AddressCard address={address} />
      <Deposits address={address} />
      <Convert address={address} />
      <CardTopUp />
      <Ways onGuide={setGuide} handle={me.data?.handle ?? null} />
      <CheckedFirst />
      <PillLink href="/receive" variant="secondary" size="lg">
        <QrCode size={20} aria-hidden="true" /> Show my Solana address
      </PillLink>
      <p className="flex items-center justify-center gap-1.5 px-1 text-center text-[12px] text-sub">
        <ArrowsLeftRight size={14} /> Price data by CoinGecko
      </p>
      <GuideSheet guide={guide} onClose={() => setGuide(null)} address={address} />
    </>
  );
}
