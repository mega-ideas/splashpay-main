"use client";

import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { Signature, WarningCircle } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { PillButton } from "@/components/glass/pill-button";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { cachedWalletProof, proofJson, useWalletProof } from "@/lib/client/wallet-proof";
import { ownerCanEdit, type MyShopResponse } from "@/lib/shop-applications";
import { draftFromApplication, isBlank, useShopDraft } from "@/components/business/draft";

// The signed-in owner behind the set-up screens: their wallet, a wallet proof
// (one "this is my wallet" signature, which can't move money) and their
// application as the server has it.

interface OwnerCtx {
  wallet: string;
  proof: string;
  me: MyShopResponse;
  reload: () => void;
}

const Ctx = createContext<OwnerCtx | null>(null);
const noSubscribe = () => () => {};

export function useOwner(): OwnerCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useOwner outside OwnerSession");
  return v;
}

// ------------------------------------------------------------ my shop, no prompt

const myShopCache = new Map<string, Promise<MyShopResponse>>();

/** Forget the loaded application (after the owner saved it), so screens read it fresh. */
export function invalidateMyShop() {
  myShopCache.clear();
}

/**
 * The signed-in owner's application, read with a wallet proof already in this
 * tab. Never asks the wallet to sign. `loaded` is false while it's loading;
 * `me` stays null when signed out, without a proof, or if it couldn't load.
 */
export function useMyShop(): { address: string | null; me: MyShopResponse | null; loaded: boolean } {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const proof = useSyncExternalStore(noSubscribe, () => cachedWalletProof(address), () => null);
  const [got, setGot] = useState<{ proof: string; me: MyShopResponse | null } | null>(null);

  useEffect(() => {
    if (!proof) return;
    let live = true;
    let p = myShopCache.get(proof);
    if (!p) {
      p = proofJson<MyShopResponse>("/api/business/shop", proof);
      myShopCache.set(proof, p);
      p.catch(() => myShopCache.delete(proof));
    }
    p.then(
      (me) => live && setGot({ proof, me }),
      () => live && setGot({ proof, me: null }),
    );
    return () => {
      live = false;
    };
  }, [proof]);

  const mine = got && got.proof === proof ? got.me : null;
  return { address, me: mine, loaded: !address || !proof || (got !== null && got.proof === proof) };
}

export function Problem({ text }: { text: string }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-2xl px-3 py-2.5 text-[14px] font-semibold" style={{ background: "var(--chip-red-bg)", color: "var(--red-text)" }}>
      <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
      {text}
    </p>
  );
}

export function Skeleton({ h = 160 }: { h?: number }) {
  return <div aria-hidden="true" className="animate-pulse rounded-[28px]" style={{ height: h, background: "var(--chip-neutral-bg)" }} />;
}

/** Proof for the signed-in wallet: a cached one, or `confirm()` asks the wallet to sign. */
export function useProofState() {
  const wallet = useSplashWallet();
  const getProof = useWalletProof();
  const address = wallet.authenticated ? wallet.address : null;
  // A proof already cached in this tab (read after hydration), or one signed just now.
  const cached = useSyncExternalStore(noSubscribe, () => cachedWalletProof(address), () => null);
  const [fresh, setFresh] = useState<{ wallet: string; proof: string } | null>(null);
  const [, setDropped] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const proof = fresh && fresh.wallet === address ? fresh.proof : cached;

  const confirm = useCallback(async () => {
    if (!address) return;
    setBusy(true);
    setProblem(null);
    try {
      const value = await getProof();
      setFresh({ wallet: address, proof: value });
    } catch (e) {
      setProblem(e instanceof Error && e.message ? e.message : "Couldn't confirm your wallet.");
    } finally {
      setBusy(false);
    }
  }, [getProof, address]);

  // proofJson already dropped a rejected proof from sessionStorage; re-render to re-read it.
  const forget = useCallback(() => {
    setFresh(null);
    setDropped((n) => n + 1);
  }, []);
  return { wallet, address, proof, busy, problem, confirm, forget };
}

export function SignInCard({ title }: { title: string }) {
  const wallet = useSplashWallet();
  return (
    <GlassCard strong className="flex flex-col gap-3 p-5">
      <p className="text-[17px] font-semibold">{title}</p>
      {wallet.configured ? (
        <PillButton onClick={wallet.login} className="self-start">
          Sign in
        </PillButton>
      ) : (
        <p className="rounded-2xl px-3 py-2 text-[13px]" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
          Sign-in isn&apos;t set up on this deployment (NEXT_PUBLIC_PRIVY_APP_ID).
        </p>
      )}
    </GlassCard>
  );
}

export function ConfirmWalletCard({ body, busy, problem, onConfirm }: { body: string; busy: boolean; problem: string | null; onConfirm: () => void }) {
  return (
    <>
      <GlassCard strong className="flex flex-col gap-3 p-5">
        <p className="text-[17px] font-semibold">Confirm it&apos;s your wallet</p>
        <p className="text-[14px] text-sub">{body} Signing a message can&apos;t move money.</p>
        <PillButton onClick={onConfirm} disabled={busy} className="self-start">
          <Signature size={18} weight="bold" />
          {busy ? "Waiting for your wallet…" : "Confirm with a signature"}
        </PillButton>
      </GlassCard>
      {problem ? <Problem text={problem} /> : null}
    </>
  );
}

/**
 * Gate for the set-up forms: signed in, wallet confirmed, application loaded.
 * A pending application is copied into an empty draft so it can be changed.
 */
export function OwnerSession({ children }: { children: React.ReactNode }) {
  const p = useProofState();
  const [me, setMe] = useState<MyShopResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const { draft, update } = useShopDraft(p.address);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const { proof, forget } = p;

  useEffect(() => {
    if (!proof) return;
    let live = true;
    proofJson<MyShopResponse>("/api/business/shop", proof)
      .then((r) => {
        if (!live) return;
        setMe(r);
        setError(null);
      })
      .catch((e: unknown) => {
        if (!live) return;
        const msg = e instanceof Error ? e.message : "Couldn't load your shop.";
        if (/confirm it's your wallet/i.test(msg)) forget();
        setError(msg);
      });
    return () => {
      live = false;
    };
  }, [proof, tick, forget]);

  useEffect(() => {
    if (me?.application && ownerCanEdit(me.application.status) && isBlank(draft)) {
      update(draftFromApplication(me.application, me.wallet, draft.tables));
    }
  }, [me, draft, update]);

  if (!p.address) return <SignInCard title="Sign in to set up your shop" />;
  if (!p.proof) {
    return (
      <ConfirmWalletCard
        body="Your shop is tied to the wallet you're signed in with. By default, takings go straight to it."
        busy={p.busy}
        problem={p.problem}
        onConfirm={p.confirm}
      />
    );
  }
  if (!me) {
    return error ? (
      <>
        <Problem text={error} />
        <PillButton variant="secondary" onClick={reload} className="self-start">
          Try again
        </PillButton>
      </>
    ) : (
      <Skeleton />
    );
  }
  return <Ctx.Provider value={{ wallet: p.address, proof: p.proof, me, reload }}>{children}</Ctx.Provider>;
}
