"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy } from "@phosphor-icons/react";
import { SubPage } from "@/components/shell/sub-page";
import { GlassCard } from "@/components/glass/glass-card";
import { PillButton } from "@/components/glass/pill-button";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { publicConfig } from "@/lib/config";
import { tokensFor } from "@/lib/solana/tokens";

export default function ReceivePage() {
  const wallet = useSplashWallet();
  const [svg, setSvg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!wallet.address) return;
    QRCode.toString(wallet.address, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#12313b", light: "#ffffff" } })
      .then(setSvg)
      .catch(() => setSvg(null));
  }, [wallet.address]);

  async function copy() {
    if (!wallet.address) return;
    await navigator.clipboard.writeText(wallet.address);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  const symbols = tokensFor(publicConfig.cluster).map((t) => t.symbol).join(", ");

  return (
    <SubPage title="Receive">
      {!wallet.authenticated || !wallet.address ? (
        <GlassCard strong className="p-5">
          <p className="text-[16px]">Sign in to see your address.</p>
          {wallet.configured ? (
            <PillButton className="mt-3" onClick={wallet.login}>
              Sign in
            </PillButton>
          ) : null}
        </GlassCard>
      ) : (
        <>
          <GlassCard strong className="flex flex-col items-center gap-4 p-6">
            <div
              className="w-[220px] overflow-hidden rounded-3xl bg-white p-3"
              role="img"
              aria-label="QR code of your Solana address"
              dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
            />
            <p className="tabular break-all text-center font-mono text-[14px]">{wallet.address}</p>
            <PillButton variant="secondary" onClick={copy}>
              {copied ? <Check size={18} weight="bold" /> : <Copy size={18} />}
              {copied ? "Copied" : "Copy address"}
            </PillButton>
          </GlassCard>
          <GlassCard className="p-4 text-[14px] text-sub">
            <p>
              Send only <b className="text-ink">{symbols}</b> on <b className="text-ink">Solana{publicConfig.cluster === "devnet" ? " devnet" : ""}</b> to this
              address. Other networks and tokens won&apos;t show up in Splash.
            </p>
            <p className="mt-2">This address is your own wallet. Splash never holds your money.</p>
          </GlassCard>
        </>
      )}
    </SubPage>
  );
}
