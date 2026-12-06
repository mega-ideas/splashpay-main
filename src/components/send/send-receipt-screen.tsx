"use client";

import { useEffect, useState } from "react";
import { RiseIn } from "@/components/glass/rise";
import { SentReceipt } from "@/components/send/sent-receipt";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { cachedWalletProof, proofJson, useWalletProof } from "@/lib/client/wallet-proof";
import { receiptPath, type SendReceiptPrivate, type SendReceiptPublic } from "@/lib/transfers/receipt";

type Answer = { receipt: SendReceiptPublic; private: SendReceiptPrivate | null };

/**
 * The lasting sent receipt. Everyone with the link sees the on-chain facts;
 * the sender or receiver can confirm their wallet to see the @handles.
 */
export function SendReceiptScreen({ receipt }: { receipt: SendReceiptPublic }) {
  const wallet = useSplashWallet();
  const getProof = useWalletProof();
  const me = wallet.authenticated ? wallet.address : null;
  const party = Boolean(me && (me === receipt.from || me === receipt.to));
  const [mine, setMine] = useState<SendReceiptPrivate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A wallet proof already in this tab: show names without asking to sign.
  useEffect(() => {
    if (!party || !me) return;
    const proof = cachedWalletProof(me);
    if (!proof) return;
    let live = true;
    proofJson<Answer>(`/api/send/${receipt.id}`, proof)
      .then((r) => live && setMine(r.private))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [party, me, receipt.id]);

  async function unlock() {
    setBusy(true);
    setError(null);
    try {
      const r = await proofJson<Answer>(`/api/send/${receipt.id}`, await getProof());
      if (!r.private) throw new Error("Only the sender and the receiver can see names.");
      setMine(r.private);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't confirm it's you.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-dvh flex-col px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-[calc(40px+env(safe-area-inset-top))]">
      <RiseIn className="flex flex-1 flex-col">
        <SentReceipt
          receipt={receipt}
          mine={mine}
          confirmed={Boolean(receipt.txSig)}
          shareUrl={receiptPath(receipt.id)}
          unlock={party ? { onClick: unlock, busy, error } : null}
        />
      </RiseIn>
    </main>
  );
}
