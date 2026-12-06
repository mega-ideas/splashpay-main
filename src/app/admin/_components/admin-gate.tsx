"use client";

import { createContext, useContext } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "@phosphor-icons/react";
import { RiseIn } from "@/components/glass/rise";
import { ConfirmWalletCard, SignInCard, useProofState } from "@/components/business/owner-session";

// Admin sign-in: the existing Privy sign-in, then one wallet-proof signature.
// The server checks that wallet against ADMIN_WALLETS on every call; this
// gate only decides what to show.

interface AdminCtx {
  wallet: string;
  proof: string;
  forget: () => void;
}

const Ctx = createContext<AdminCtx | null>(null);

export function useAdmin(): AdminCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAdmin outside AdminGate");
  return v;
}

/**
 * Admin page chrome. Phone first; on a laptop it widens past the phone frame
 * (440 px) so shop details are easier to read.
 */
export function AdminFrame({ title, back, children }: { title: string; back?: string; children: React.ReactNode }) {
  return (
    <main className="relative min-h-dvh px-4 pb-12 pt-[calc(14px+env(safe-area-inset-top))] md:left-1/2 md:w-[min(calc(100vw-48px),960px)] md:-translate-x-1/2">
      <RiseIn className="flex flex-col gap-4">
        <header data-rise className="flex items-center gap-3">
          {back ? (
            <Link href={back} aria-label="Back" className="glass press grid h-12 w-12 place-items-center rounded-full" style={{ borderRadius: 999 }}>
              <ArrowLeft size={22} />
            </Link>
          ) : (
            <span className="orb orb-ink h-12 w-12" aria-hidden="true">
              <ShieldCheck size={22} weight="fill" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-sub">Splashz admin</p>
            <h1 className="text-[22px] font-bold leading-tight tracking-tight">{title}</h1>
          </div>
        </header>
        {children}
      </RiseIn>
    </main>
  );
}

export function AdminGate({ children }: { children: React.ReactNode }) {
  const p = useProofState();
  if (!p.address) return <SignInCard title="Sign in with your admin wallet" />;
  if (!p.proof) {
    return (
      <ConfirmWalletCard
        body="Only wallets on the Splashz admin list can review shops. Each request carries this signature."
        busy={p.busy}
        problem={p.problem}
        onConfirm={p.confirm}
      />
    );
  }
  return <Ctx.Provider value={{ wallet: p.address, proof: p.proof, forget: p.forget }}>{children}</Ctx.Provider>;
}
