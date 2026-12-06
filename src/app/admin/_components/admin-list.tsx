"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowsClockwise, CaretRight } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { PillButton } from "@/components/glass/pill-button";
import { Chip } from "@/components/shops/shop-bits";
import { Problem, Skeleton } from "@/components/business/owner-session";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { WALLET_PROOF_HEADER, decodeWalletProof } from "@/lib/wallet-proof";
import { forgetWalletProof } from "@/lib/client/wallet-proof";
import { categoryLabel, type ShopStatus } from "@/lib/shops";
import { useAdmin } from "./admin-gate";

export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

export const STATUS_LABEL: Record<ShopStatus, string> = {
  pending: "Waiting for approval",
  approved: "Approved",
  live: "Live",
  rejected: "Not approved",
};

export function StatusChip({ status }: { status: ShopStatus }) {
  return <Chip tone={status === "pending" ? "gold" : status === "live" ? "teal" : "neutral"}>{STATUS_LABEL[status]}</Chip>;
}

export interface AdminResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

/** Admin API call with the wallet proof. Never throws; the status tells the screen what to say. */
export async function adminFetch<T>(url: string, proof: string, body?: unknown): Promise<AdminResult<T>> {
  try {
    const r = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json", [WALLET_PROOF_HEADER]: proof },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    const data = (await r.json().catch(() => ({}))) as T & { error?: string };
    if (r.status === 401) {
      forgetWalletProof(decodeWalletProof(proof)?.wallet);
    }
    return r.ok ? { ok: true, status: r.status, data, error: null } : { ok: false, status: r.status, data: null, error: data.error ?? `Request failed (${r.status})` };
  } catch {
    return { ok: false, status: 0, data: null, error: "Couldn't reach Splashz. Check your connection." };
  }
}

/** What to show when the server refuses: not an admin, not set up, or the proof expired. */
export function Refused({ res }: { res: AdminResult<unknown> }) {
  const { wallet, forget } = useAdmin();
  const splash = useSplashWallet();
  if (res.status === 403) {
    return (
      <GlassCard className="flex flex-col gap-3 p-5">
        <p className="text-[17px] font-semibold">This wallet isn&apos;t a Splashz admin</p>
        <p className="text-[14px] text-sub">
          Signed in as <span className="tabular break-all font-mono text-ink">{wallet}</span>. Ask Sebastian or Sky to add it to ADMIN_WALLETS.
        </p>
        <PillButton variant="secondary" className="self-start" onClick={() => void splash.logout()}>
          Sign out
        </PillButton>
      </GlassCard>
    );
  }
  if (res.status === 401) {
    return (
      <>
        <Problem text={res.error ?? "Please confirm it's your wallet again."} />
        <PillButton variant="secondary" className="self-start" onClick={forget}>
          Confirm again
        </PillButton>
      </>
    );
  }
  return <Problem text={res.error ?? "Something went wrong."} />;
}

interface Row {
  id: string;
  slug: string;
  name: string;
  category: string;
  city: string | null;
  status: ShopStatus;
  isDemo: boolean;
  ownerWallet: string | null;
  settlementWallet: string;
  menuCount: number;
}

const GROUPS: Array<{ status: ShopStatus; title: string; empty: string }> = [
  { status: "pending", title: "Applications", empty: "No applications waiting." },
  { status: "approved", title: "Approved, not taking payments", empty: "None." },
  { status: "live", title: "Live", empty: "No live shops yet." },
  { status: "rejected", title: "Not approved", empty: "None." },
];

export function AdminList() {
  const { proof } = useAdmin();
  const [res, setRes] = useState<AdminResult<{ admin: string; shops: Row[] }> | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let live = true;
    adminFetch<{ admin: string; shops: Row[] }>("/api/admin/shops", proof).then((r) => live && setRes(r));
    return () => {
      live = false;
    };
  }, [proof, tick]);

  if (!res) return <Skeleton h={240} />;
  if (!res.ok || !res.data) return <Refused res={res} />;
  const shops = res.data.shops;

  return (
    <>
      <div data-rise className="flex items-center justify-between gap-3 px-1">
        <p className="text-[14px] text-sub">
          Signed in as <span className="tabular font-mono">{short(res.data.admin)}</span>
        </p>
        <PillButton variant="secondary" onClick={reload} aria-label="Refresh">
          <ArrowsClockwise size={18} weight="bold" />
        </PillButton>
      </div>
      {GROUPS.map((g) => {
        const rows = shops.filter((s) => s.status === g.status);
        return (
          <section key={g.status} data-rise aria-labelledby={`h-${g.status}`} className="flex flex-col gap-2">
            <h2 id={`h-${g.status}`} className="px-1 text-[15px] font-semibold">
              {g.title} · {rows.length}
            </h2>
            {rows.length === 0 ? (
              <p className="px-1 text-[14px] text-sub">{g.empty}</p>
            ) : (
              <ul aria-label={g.title} className="glass flex flex-col divide-y divide-line">
                {rows.map((s) => (
                  <li key={s.id}>
                    <Link href={`/admin/shops/${s.id}`} className="press flex min-h-[64px] items-center gap-3 px-4 py-3">
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-[16px] font-semibold">{s.name}</span>
                          {s.isDemo ? <Chip tone="neutral">Demo shop by Move Labs</Chip> : null}
                        </span>
                        <span className="block truncate text-[13px] text-sub">
                          {[categoryLabel(s.category), s.city].filter(Boolean).join(" · ")} · {s.menuCount} items
                          {s.ownerWallet ? ` · owner ${short(s.ownerWallet)}` : " · added by script"}
                        </span>
                      </span>
                      <StatusChip status={s.status} />
                      <CaretRight size={18} className="shrink-0 text-sub" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </>
  );
}
