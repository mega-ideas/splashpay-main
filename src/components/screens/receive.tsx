"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { ArrowDown, CaretRight, Check, Copy, Export } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useJson } from "@/lib/client/hooks";
import { publicConfig } from "@/lib/config";
import { requestAmount, solanaPayRequestUrl } from "@/lib/receive";
import { tokensFor, type TokenSymbol } from "@/lib/solana/tokens";
import { cn } from "@/lib/cn";
import { ArtHero } from "@/components/blueprint/blueprint-art";

// Receive (v7 Receive): My QR is the plain address; Request amount is a
// Solana Pay link for one token and amount, so the payer's wallet fills both
// in. Either way the money lands in the user's own wallet.

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** QR as SVG. The code sits on a white tile in both themes so every camera reads it. */
function useQrSvg(text: string | null): string | null {
  const [svg, setSvg] = useState<{ for: string; svg: string } | null>(null);
  useEffect(() => {
    if (!text) return;
    let live = true;
    QRCode.toString(text, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0B0F17", light: "#ffffff" } })
      .then((s) => live && setSvg({ for: text, svg: s }))
      .catch(() => live && setSvg(null));
    return () => {
      live = false;
    };
  }, [text]);
  return svg && svg.for === text ? svg.svg : null;
}

function QrTile({ svg, label }: { svg: string | null; label: string }) {
  return (
    <div
      className="aspect-square w-[220px] overflow-hidden rounded-3xl bg-white p-3"
      role="img"
      aria-label={label}
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  );
}

function useCopied() {
  const [copied, setCopied] = useState<string | null>(null);
  async function copy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      /* clipboard blocked: the text is on screen to copy by hand */
    }
  }
  return { copied, copy };
}

async function shareOrCopy(text: string, onCopied: () => void) {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: "Pay me on Splashz", text });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    onCopied();
  } catch {
    /* nothing else to try */
  }
}

function MyQr({ address, handle }: { address: string; handle: string | null }) {
  const svg = useQrSvg(address);
  const { copied, copy } = useCopied();
  const symbols = tokensFor(publicConfig.cluster).map((t) => t.symbol).join(", ");
  return (
    <>
      <GlassCard strong className="flex flex-col items-center gap-3 p-6">
        <QrTile svg={svg} label="QR code of your Solana address" />
        {handle ? <p className="text-[20px] font-bold tracking-tight">@{handle}</p> : null}
        <div className="flex items-center gap-2">
          <span className="tabular font-mono text-[15px]" title={address}>
            {short(address)}
          </span>
          <PillButton variant="secondary" onClick={() => copy("address", address)} aria-label={copied === "address" ? "Copied" : "Copy address"}>
            {copied === "address" ? <Check size={18} weight="bold" /> : <Copy size={18} />}
            {copied === "address" ? "Copied" : "Copy"}
          </PillButton>
        </div>
        <p className="tabular break-all text-center font-mono text-[12px] text-sub">{address}</p>
      </GlassCard>
      <GlassCard className="p-4 text-[14px] text-sub">
        <p>
          Send only <b className="text-ink">{symbols}</b> on <b className="text-ink">Solana{publicConfig.cluster === "devnet" ? " devnet" : ""}</b> to this
          address. Other networks and tokens won&apos;t show up in Splashz.
        </p>
        <p className="mt-2">This address is your own wallet. Splashz never holds your money.</p>
      </GlassCard>
    </>
  );
}

function RequestAmount({ address }: { address: string }) {
  const tokens = tokensFor(publicConfig.cluster);
  const [symbol, setSymbol] = useState<TokenSymbol>(tokens[0]?.symbol ?? "USDC");
  const [input, setInput] = useState("");
  const token = tokens.find((t) => t.symbol === symbol) ?? tokens[0]!;
  const amount = requestAmount(input, token.decimals);
  const url = amount ? solanaPayRequestUrl({ address, amount, mint: token.mint, label: "Splashz" }) : null;
  const svg = useQrSvg(url);
  const { copied, copy } = useCopied();

  return (
    <GlassCard strong className="flex flex-col items-center gap-3 p-5">
      {tokens.length > 1 ? (
        <div className="flex gap-2" role="radiogroup" aria-label="Token">
          {tokens.map((t) => (
            <button
              key={t.symbol}
              type="button"
              role="radio"
              aria-checked={t.symbol === symbol}
              onClick={() => setSymbol(t.symbol)}
              className={cn("min-h-11 rounded-full px-4 text-[13px] font-semibold", t.symbol === symbol ? "btn-primary" : "btn-secondary")}
            >
              {t.symbol}
            </button>
          ))}
        </div>
      ) : null}
      <label className="flex flex-col items-center">
        <span className="text-[14px] text-sub">Amount in {symbol}</span>
        <span className="flex items-baseline gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value.replace(/[^\d.]/g, ""))}
            inputMode="decimal"
            placeholder="0.00"
            aria-label={`Amount in ${symbol}`}
            className="amount w-[6ch] bg-transparent text-center text-[48px] outline-none"
          />
          <span className="text-[17px] font-semibold text-sub">{symbol}</span>
        </span>
      </label>
      {input && !amount ? <p className="text-[13px] text-red">Enter an amount like 25 or 12.50.</p> : null}
      {url ? (
        <>
          <QrTile svg={svg} label={`QR code requesting ${amount} ${symbol}`} />
          <p className="text-center text-[13px] text-sub">Any Solana Pay wallet fills in {amount} {symbol} to your wallet. They still approve it themselves.</p>
          <div className="grid w-full grid-cols-2 gap-2">
            <PillButton variant="secondary" onClick={() => copy("link", url)}>
              {copied === "link" ? <Check size={18} weight="bold" /> : <Copy size={18} />}
              {copied === "link" ? "Copied" : "Copy link"}
            </PillButton>
            <PillButton onClick={() => shareOrCopy(url, () => void copy("link", url))}>
              <Export size={18} /> Share
            </PillButton>
          </div>
        </>
      ) : (
        <p className="text-center text-[13px] text-sub">Type an amount to make a QR for exactly that much.</p>
      )}
    </GlassCard>
  );
}

export function ReceiveScreen() {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const me = useJson<{ handle: string | null }>(address ? `/api/me?wallet=${address}` : null);
  const [tab, setTab] = useState<"qr" | "request">("qr");
  const [shared, setShared] = useState(false);
  const markShared = () => {
    setShared(true);
    window.setTimeout(() => setShared(false), 1600);
  };

  if (!address) {
    return (
      <GlassCard data-rise strong className="p-5">
        <ArtHero name="receive" className="mb-3" />
        <p className="text-[16px]">Sign in to see your address.</p>
        {wallet.configured ? (
          <PillButton className="mt-3" onClick={wallet.login}>
            Sign in
          </PillButton>
        ) : null}
      </GlassCard>
    );
  }

  const handle = me.data?.handle ?? null;
  const shareText = handle ? `Pay me on Splashz: @${handle} · my Solana address ${address}` : `My Solana address: ${address}`;

  return (
    <>
      <div data-rise role="tablist" aria-label="Receive" className="grid grid-cols-2 gap-1 rounded-full p-1" style={{ background: "var(--chip-neutral-bg)" }}>
        {(
          [
            ["qr", "My QR"],
            ["request", "Request amount"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`rtab-${id}`}
            aria-selected={tab === id}
            aria-controls={`rpanel-${id}`}
            onClick={() => setTab(id)}
            className={cn("min-h-11 rounded-full text-[14px]", tab === id ? "bg-surface font-semibold text-ink" : "font-medium text-sub")}
          >
            {label}
          </button>
        ))}
      </div>

      <div data-rise id={`rpanel-${tab}`} role="tabpanel" aria-labelledby={`rtab-${tab}`} className="flex flex-col gap-4">
        {tab === "qr" ? <MyQr address={address} handle={handle} /> : <RequestAmount address={address} />}
      </div>

      <Link data-rise href="/add" className="glass press flex min-h-16 items-center gap-3 p-3">
        <Orb tone="gold" size="md">
          <ArrowDown size={20} weight="bold" />
        </Orb>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold">Add money</span>
          <span className="block truncate text-[13px] text-sub">From Hata, BLOX or your own wallet</span>
        </span>
        <CaretRight size={16} className="text-sub" aria-hidden="true" />
      </Link>

      {tab === "qr" ? (
        <PillButton data-rise size="lg" onClick={() => shareOrCopy(shareText, markShared)}>
          {shared ? <Check size={20} weight="bold" /> : <Export size={20} />}
          {shared ? "Copied to share" : "Share my address"}
        </PillButton>
      ) : null}
    </>
  );
}
