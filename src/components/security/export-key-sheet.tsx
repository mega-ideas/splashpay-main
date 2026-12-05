"use client";

import { useState } from "react";
import { Key } from "@phosphor-icons/react";
import { Orb } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { useSplashWallet } from "@/components/wallet/wallet-provider";

export const EXPORT_WARNINGS = [
  "Anyone with this key can take all your money.",
  "No one from Splash will ever ask you for it. Anyone who does is trying to steal from you.",
  "Only use it to move your wallet into Phantom or another wallet you trust. Don't screenshot it or paste it anywhere else.",
] as const;

/**
 * Export private key (spec 5.7a). A checkbox and three warnings first; then
 * Privy's own secure window shows the key (useExportWallet from
 * @privy-io/react-auth/solana, via the wallet provider). Splash's code never
 * receives the key.
 */
export function ExportKeySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const wallet = useSplashWallet();
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    setUnderstood(false);
    setError(null);
    onClose();
  }

  async function show() {
    setError(null);
    if (!wallet.address || wallet.userId?.startsWith("watch:")) {
      setError("This is a watch-only test wallet. It has no key to export.");
      return;
    }
    setBusy(true);
    try {
      await wallet.exportKey();
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The export window didn't open.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={close} title="Export private key">
      <div className="flex items-center gap-3">
        <Orb tone="red" size="lg">
          <Key size={26} weight="fill" />
        </Orb>
        <div>
          <p className="text-[20px] font-bold leading-tight">Export private key</p>
          <p className="text-[14px] text-sub">It opens in a secure window that Splash can&apos;t read.</p>
        </div>
      </div>
      <ol aria-label="Before you export" className="mt-4 flex flex-col gap-2">
        {EXPORT_WARNINGS.map((w) => (
          <li key={w} className="rounded-2xl px-3.5 py-3 text-[14px]" style={{ background: "var(--chip-red-bg)", color: "var(--red-text)" }}>
            {w}
          </li>
        ))}
      </ol>
      <p className="mt-3 px-1 text-[14px] font-semibold">Splash will never ask for your private key.</p>
      <label className="mt-2 flex min-h-11 items-center gap-3 px-1 text-[14px] font-semibold">
        <input
          type="checkbox"
          checked={understood}
          onChange={(e) => setUnderstood(e.target.checked)}
          className="h-5 w-5 accent-[var(--red-text)]"
        />
        I understand and I&apos;m in a private place
      </label>
      {error ? (
        <p role="alert" className="mt-1 px-1 text-[13px] font-semibold text-red">
          {error}
        </p>
      ) : null}
      <PillButton size="lg" className="mt-3" disabled={!understood || busy} onClick={show}>
        {busy ? "Opening…" : "Show my key"}
      </PillButton>
      <PillButton variant="ghost" className="mt-1 w-full" onClick={close}>
        Cancel
      </PillButton>
    </Sheet>
  );
}
