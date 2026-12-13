"use client";

import { useEffect, useState } from "react";
import { Check, PaintBrush, SealCheck } from "@/components/icons";
import { CardArt } from "@/components/card/card-art";
import { PillButton } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { applyCardColor, fetchPrefs, patchPrefs } from "@/lib/client/palette";
import { cachedProofHeaders, cachedWalletProof, proofJson, useWalletProof } from "@/lib/client/wallet-proof";
import { NFT_HINT, NFT_LEFT_WALLET, type CardNft } from "@/lib/card-nfts";
import { CARD_COLORS, type CardColor } from "@/lib/prefs";
import { cn } from "@/lib/cn";

// "Design your card" (D57, D58): a concept. The user picks one of five colours
// and, optionally, an NFT from their own wallet. "Join the waitlist" saves the
// design; nothing is issued and the concept banner stays.

const COLOR_LABEL: Record<CardColor, string> = { clean: "Clean", electric: "Electric", lime: "Lime", midnight: "Midnight", coral: "Coral" };

type SavedNft = { id: string; imageUrl: string; collectionName?: string | null };
type NftState = { status: "idle" | "loading" | "failed" } | { status: "ready"; nfts: CardNft[] };

export function CardDesigner({ frozen = false }: { frozen?: boolean }) {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const getProof = useWalletProof();

  const [color, setColor] = useState<CardColor | null>(null);
  const [nft, setNft] = useState<SavedNft | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [draftColor, setDraftColor] = useState<CardColor | null>(null);
  const [draftNft, setDraftNft] = useState<SavedNft | null>(null);
  const [nfts, setNfts] = useState<NftState>({ status: "idle" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The saved design, then the ownership re-check (D58): if the NFT has left
  // this wallet, the server clears it and the card falls back to its colour.
  // Both need a wallet proof this tab already holds; opening Card never pops a
  // signing prompt (the proof comes with the first save or any money action).
  useEffect(() => {
    if (!address) return;
    let live = true;
    void (async () => {
      if (!cachedWalletProof(address)) return; // The card follows the theme.
      const prefs = await fetchPrefs(address);
      if (!live || !prefs) return;
      setColor(prefs.cardColor);
      applyCardColor(prefs.cardColor); // Home's balance card wears it too.
      setNft(prefs.cardNftAssetId && prefs.cardNftImageUrl ? { id: prefs.cardNftAssetId, imageUrl: prefs.cardNftImageUrl } : null);
      if (!prefs.cardNftAssetId) return;
      try {
        const r = await fetch("/api/card/nfts?check=1", { headers: cachedProofHeaders(address), cache: "no-store" });
        if (!live || !r.ok) return; // Can't check right now: keep what's saved.
        const body = (await r.json()) as { nft: SavedNft | null; left: boolean };
        if (body.left) {
          setNft(null);
          setNotice(NFT_LEFT_WALLET);
        }
      } catch {
        /* offline: keep what's saved */
      }
    })();
    return () => {
      live = false;
    };
  }, [address]);

  function openSheet() {
    // A colour picked earlier (signed out, or not saved yet) stays picked.
    setDraftColor((picked) => color ?? picked);
    setDraftNft(nft);
    setStep(1);
    setError(null);
    setOpen(true);
  }

  async function loadNfts() {
    setNfts({ status: "loading" });
    setStep(2);
    try {
      const proof = await getProof();
      const body = await proofJson<{ nfts: CardNft[] }>("/api/card/nfts", proof);
      setNfts({ status: "ready", nfts: body.nfts });
    } catch {
      // Colours only: back to step 1 with a way to try again.
      setNfts({ status: "failed" });
      setStep(1);
    }
  }

  async function join() {
    if (!address) return;
    setSaving(true);
    setError(null);
    try {
      const proof = await getProof();
      const saved = await patchPrefs(
        address,
        { cardColor: draftColor, cardNftAssetId: draftNft?.id ?? null, cardNftImageUrl: draftNft?.imageUrl ?? null, cardWaitlist: true },
        proof,
      );
      if (!saved) throw new Error("not saved");
      setColor(saved.cardColor);
      applyCardColor(saved.cardColor);
      setNft(saved.cardNftAssetId && saved.cardNftImageUrl ? { id: saved.cardNftAssetId, imageUrl: saved.cardNftImageUrl } : null);
      setNotice("Design saved. You're on the waitlist.");
      setOpen(false);
    } catch {
      setError("Couldn't save your design. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const nftList = nfts.status === "ready" ? nfts.nfts : [];
  const picked = draftNft ? (nftList.find((n) => n.id === draftNft.id)?.collectionName ?? draftNft.collectionName ?? null) : null;

  return (
    <>
      <div data-rise className="flex flex-col gap-2.5">
        <CardArt color={color} nftImageUrl={nft?.imageUrl ?? null} frozen={frozen} />
        {notice ? (
          <p role="status" className="rounded-[14px] px-3 py-2 text-[13px] font-semibold" style={{ background: "var(--well-strong)", color: "var(--text)" }}>
            {notice}
          </p>
        ) : null}
        <PillButton variant="secondary" onClick={openSheet} className="w-full">
          <PaintBrush size={18} weight="bold" aria-hidden="true" />
          Design your card
        </PillButton>
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} title={step === 1 ? "Design your card" : "Add an NFT (optional)"}>
        <div className="flex flex-col gap-4">
          <CardArt color={draftColor} nftImageUrl={draftNft?.imageUrl ?? null} />

          {step === 1 ? (
            <>
              <div role="radiogroup" aria-label="Card colour" className="flex justify-between gap-2">
                {CARD_COLORS.map((c) => {
                  const active = draftColor === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      aria-label={COLOR_LABEL[c]}
                      onClick={() => setDraftColor(c)}
                      className="press flex min-w-11 flex-1 flex-col items-center gap-1.5"
                    >
                      <span
                        className={cn("grid h-11 w-11 place-items-center rounded-full text-white", active && "ring-2 ring-offset-2")}
                        style={{ background: `var(--card-${c})`, ["--tw-ring-color" as string]: "var(--accent)", ["--tw-ring-offset-color" as string]: "var(--surface)" }}
                      >
                        {active ? <Check size={18} weight="bold" aria-hidden="true" /> : null}
                      </span>
                      <span className={cn("text-[12px]", active ? "font-semibold text-ink" : "text-sub")}>{COLOR_LABEL[c]}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[12.5px] text-sub">{draftColor ? `${COLOR_LABEL[draftColor]} card.` : "Until you pick, the card follows your theme."}</p>

              {nfts.status === "failed" ? (
                <div role="alert" className="flex items-center justify-between gap-3 rounded-[14px] px-3 py-2" style={{ background: "var(--well-strong)" }}>
                  <span className="text-[13px] font-semibold text-ink">Couldn&apos;t load your NFTs. Try again</span>
                  <PillButton variant="ghost" onClick={() => void loadNfts()} className="shrink-0 px-3 text-accent">
                    Try again
                  </PillButton>
                </div>
              ) : null}

              {!address ? (
                <>
                  <p className="text-[13px] text-sub">Sign in to add an NFT and join the waitlist.</p>
                  {wallet.configured ? (
                    <PillButton onClick={wallet.login} className="w-full">
                      Sign in
                    </PillButton>
                  ) : (
                    <p className="text-[13px] text-sub">Sign-in is unavailable right now.</p>
                  )}
                </>
              ) : nfts.status === "failed" ? (
                <PillButton onClick={() => void join()} disabled={saving} className="w-full">
                  {saving ? "Saving…" : "Join the waitlist"}
                </PillButton>
              ) : (
                <PillButton onClick={() => void loadNfts()} className="w-full">
                  Next: add an NFT
                </PillButton>
              )}
            </>
          ) : (
            <>
              {nfts.status === "loading" ? (
                <div className="grid grid-cols-3 gap-2" aria-busy="true" aria-label="Loading your NFTs">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="aspect-square animate-pulse rounded-[12px]" style={{ background: "var(--well-strong)" }} />
                  ))}
                </div>
              ) : (
                <div role="radiogroup" aria-label="Your NFTs" className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!draftNft}
                    onClick={() => setDraftNft(null)}
                    className={cn("press grid aspect-square place-items-center rounded-[12px] text-[13px] font-semibold", !draftNft ? "text-ink ring-2" : "text-sub")}
                    style={{ background: "var(--well-strong)", ["--tw-ring-color" as string]: "var(--accent)" }}
                  >
                    No NFT
                  </button>
                  {nftList.map((n) => {
                    const active = draftNft?.id === n.id;
                    return (
                      <button
                        key={n.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={n.collectionName ? `${n.collectionName}, verified collection` : "NFT from a verified collection"}
                        onClick={() => setDraftNft({ id: n.id, imageUrl: n.cdnUri, collectionName: n.collectionName })}
                        className={cn("press relative aspect-square overflow-hidden rounded-[12px]", active && "ring-2")}
                        style={{ background: "var(--well-strong)", ["--tw-ring-color" as string]: "var(--accent)" }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={n.cdnUri} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                        {active ? (
                          <span className="btn-primary absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full">
                            <Check size={13} weight="bold" aria-hidden="true" />
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
              {nfts.status === "ready" && nftList.length === 0 ? (
                <p className="text-[13px] text-sub">None of your NFTs can go on the card. It takes still images from verified collections, with a known file size up to 20 MB.</p>
              ) : null}
              {draftNft ? (
                <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                  <SealCheck size={16} weight="fill" className="text-green" aria-hidden="true" />
                  {picked ? `${picked} · Verified collection` : "Verified collection"}
                </p>
              ) : null}
              <p className="text-[12.5px] text-sub">{NFT_HINT}</p>
              <div className="flex gap-2">
                <PillButton variant="secondary" onClick={() => setStep(1)} className="flex-1">
                  Back
                </PillButton>
                <PillButton onClick={() => void join()} disabled={saving || nfts.status === "loading"} className="flex-[2]">
                  {saving ? "Saving…" : "Join the waitlist"}
                </PillButton>
              </div>
            </>
          )}
          {error ? (
            <p role="alert" className="text-[13px] font-semibold text-red">
              {error}
            </p>
          ) : null}
        </div>
      </Sheet>
    </>
  );
}
