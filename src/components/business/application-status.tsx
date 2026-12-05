"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { CheckCircle, Hourglass, Storefront } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillLink } from "@/components/glass/pill-button";
import { Chip } from "@/components/shops/shop-bits";
import { useOwner } from "@/components/business/owner-session";
import { useShopDraft } from "@/components/business/draft";
import { TableCodes } from "@/components/business/table-codes";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { cachedWalletProof, proofJson } from "@/lib/client/wallet-proof";
import { categoryLabel } from "@/lib/shops";
import { formatRinggit } from "@/lib/money";
import { OWNER_STATUS, type MyApplication, type MyShopResponse } from "@/lib/shop-applications";

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** The owner's application as Splash has it: Waiting for approval, Approved or Live. */
export function ApplicationStatus({ appUrl }: { appUrl: string }) {
  const { me, wallet } = useOwner();
  const { draft } = useShopDraft(wallet);
  const app = me.application;

  if (!app) {
    return (
      <GlassCard className="flex flex-col gap-3 p-5">
        <h2 className="text-[18px] font-bold">You haven&apos;t sent an application yet</h2>
        <p className="text-[14px] text-sub">Add your shop&apos;s details and menu, then send it for approval on the last step.</p>
        <PillLink href="/business/shop/details" className="self-start">
          Start with your details
        </PillLink>
      </GlassCard>
    );
  }

  const s = OWNER_STATUS[app.status];
  const rows: Array<[string, string]> = [
    ["Shop", app.name],
    ["Type and area", [categoryLabel(app.category), app.city].filter(Boolean).join(" · ")],
    ["Menu", `${app.menu.length} ${app.menu.length === 1 ? "item" : "items"}`],
    ["Takings go to", `${app.settlementWallet === me.wallet ? "Your Splash wallet" : "Your linked wallet"} ${short(app.settlementWallet)}`],
  ];
  if (app.ssmNo) rows.push(["SSM number", app.ssmNo]);

  return (
    <>
      <GlassCard strong className="flex flex-col items-start gap-3 p-5" aria-live="polite">
        <Orb tone={app.status === "live" ? "green" : app.status === "approved" ? "teal" : "gold"} size="lg">
          {app.status === "pending" ? <Hourglass size={26} weight="fill" /> : app.status === "live" ? <CheckCircle size={28} weight="fill" /> : <Storefront size={26} weight="fill" />}
        </Orb>
        <h2 className="text-[22px] font-bold leading-tight">{s.label}</h2>
        <p className="text-[15px] text-sub">{s.body}</p>
      </GlassCard>

      <dl data-rise aria-label="Your application" className="glass flex flex-col divide-y divide-line">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-start justify-between gap-3 px-4 py-3 text-[15px]">
            <dt className="shrink-0 text-sub">{k}</dt>
            <dd className="min-w-0 break-words text-right font-semibold">{v}</dd>
          </div>
        ))}
      </dl>

      {app.menu.length > 0 ? (
        <ul data-rise aria-label="Menu you sent" className="glass flex flex-col divide-y divide-line">
          {app.menu.map((m) => (
            <li key={m.name} className="flex items-center justify-between gap-3 px-4 py-3 text-[15px]">
              <span className="min-w-0 truncate">{m.name}</span>
              <span className="tabular shrink-0">{formatRinggit(m.priceMyrSen)}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {app.status === "pending" ? (
        <PillLink href="/business/shop/details" variant="secondary" size="lg">
          Change my application
        </PillLink>
      ) : null}

      {app.status === "live" ? (
        <>
          <div data-rise className="flex flex-col gap-2">
            <PillLink href={`/shops/${app.slug}`} variant="secondary">
              Open your shop page
            </PillLink>
            <PillLink href={`/shop/${app.slug}`} variant="secondary">
              Orders and takings
            </PillLink>
          </div>
          <TableCodes appUrl={appUrl} shop={{ slug: app.slug, label: app.name }} initial={draft.tables} />
        </>
      ) : null}
    </>
  );
}

/** A status chip on the For business screen, when this tab already has a wallet proof. No signing prompt. */
export function MyShopChip() {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const proof = useSyncExternalStore(
    () => () => {},
    () => cachedWalletProof(address),
    () => null,
  );
  const [app, setApp] = useState<MyApplication | null>(null);

  useEffect(() => {
    if (!proof) return;
    let live = true;
    proofJson<MyShopResponse>("/api/business/shop", proof)
      .then((r) => live && setApp(r.application))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [proof]);

  if (!app) return null;
  return (
    <p className="flex flex-wrap items-center gap-2 text-[14px]">
      <Chip tone={app.status === "pending" ? "gold" : "teal"}>{OWNER_STATUS[app.status].label}</Chip>
      <span className="min-w-0 truncate font-semibold">{app.name}</span>
    </p>
  );
}
