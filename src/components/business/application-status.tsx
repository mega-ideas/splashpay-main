"use client";

import { CheckCircle, FileText, Hourglass, IdentificationCard, SealCheck, Storefront, WarningCircle } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { PillLink } from "@/components/glass/pill-button";
import { Chip } from "@/components/shops/shop-bits";
import { ShareLinkButton } from "@/components/shops/share-link";
import { useMyShop, useOwner } from "@/components/business/owner-session";
import { useShopDraft } from "@/components/business/draft";
import { TableCodes } from "@/components/business/table-codes";
import { categoryLabel, clampTables, isListed, shopPageLink } from "@/lib/shops";
import { formatRinggit } from "@/lib/money";
import { OWNER_STATUS, REVIEW_CHIP, type MyApplication } from "@/lib/shop-applications";

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

function statusTone(app: MyApplication): OrbTone {
  if (app.status === "live") return "green";
  if (app.status === "approved") return "teal";
  if (app.status === "rejected") return "red";
  return "gold";
}

function StatusIcon({ app }: { app: MyApplication }) {
  if (app.status === "pending") return <Hourglass size={26} weight="fill" />;
  if (app.status === "live") return <CheckCircle size={28} weight="fill" />;
  if (app.status === "rejected") return <WarningCircle size={28} weight="fill" />;
  return <Storefront size={26} weight="fill" />;
}

/** The admin's reason and the way back in, for a rejected application. */
function FixAndSendAgain({ app }: { app: MyApplication }) {
  return (
    <>
      {app.rejectReason ? (
        <p className="text-[15px]">
          <span className="text-sub">Splashz says: </span>
          <span className="font-semibold">{app.rejectReason}</span>
        </p>
      ) : null}
      <PillLink href="/business/shop/details" className="self-start">
        Fix and send again
      </PillLink>
    </>
  );
}

/** The owner's application as Splash has it: Waiting for approval, Approved, Live or Not approved. */
export function ApplicationStatus({ appUrl }: { appUrl: string }) {
  const { me, wallet } = useOwner();
  const { draft } = useShopDraft(wallet);
  const app = me.application;

  if (!app) {
    return (
      <GlassCard className="flex flex-col gap-3 p-5">
        <h2 className="text-[18px] font-bold">You haven&apos;t sent an application yet</h2>
        <p className="text-[14px] text-sub">Add your shop&apos;s details and continue: that sends them to Splashz for review.</p>
        <PillLink href="/business/shop/details" className="self-start">
          Start with your details
        </PillLink>
      </GlassCard>
    );
  }

  const s = OWNER_STATUS[app.status];
  const tables = clampTables(draft.tables);
  const rows: Array<[string, string]> = [
    ["Shop", app.name],
    ["Type and area", [categoryLabel(app.category), app.city].filter(Boolean).join(" · ")],
  ];
  if (isListed(app.status)) rows.push(["In Shops on Splashz", "Yes"]);
  rows.push(
    ["Menu", app.menu.length === 0 ? "Not added yet" : `${app.menu.length} ${app.menu.length === 1 ? "item" : "items"}`],
    ["Table QR codes", `${tables} + takeaway`],
    ["Takings go to", `${app.settlementWallet === me.wallet ? "Your Splashz wallet" : "Your linked wallet"} ${short(app.settlementWallet)}`],
  );
  if (app.ssmNo) rows.push(["SSM number", app.ssmNo]);

  return (
    <>
      <GlassCard strong className="flex flex-col items-start gap-3 p-5" aria-live="polite">
        <Orb tone={statusTone(app)} size="lg">
          <StatusIcon app={app} />
        </Orb>
        <h2 className="text-[22px] font-bold leading-tight">{s.label}</h2>
        <p className="text-[15px] text-sub">{s.body}</p>
        {app.status === "rejected" ? <FixAndSendAgain app={app} /> : null}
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
              <span className="min-w-0 truncate">
                {m.name}
                {m.category ? <span className="text-sub"> · {m.category}</span> : null}
              </span>
              <span className="tabular shrink-0">{formatRinggit(m.priceMyrSen)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <PillLink href="/business/shop/menu-photo" variant="secondary" size="lg">
          Add your menu
        </PillLink>
      )}

      {app.status === "pending" ? (
        <PillLink href="/business/shop/details" variant="secondary" size="lg">
          Change my application
        </PillLink>
      ) : null}

      {isListed(app.status) ? (
        <div data-rise className="flex flex-col gap-2">
          {app.status === "live" ? (
            <PillLink href={`/shop/${app.slug}`} variant="secondary" size="lg">
              Open orders and takings
            </PillLink>
          ) : null}
          <ShareLinkButton
            url={shopPageLink(appUrl, app.slug)}
            title={app.name}
            text={`${app.name} takes Splashz`}
            label="Share your shop link"
            size="lg"
          />
          <PillLink href={`/shops/${app.slug}`} variant="secondary">
            Open your shop page
          </PillLink>
        </div>
      ) : null}

      {app.status === "live" ? <TableCodes appUrl={appUrl} shop={{ slug: app.slug, label: app.name, live: true }} initial={tables} /> : null}
    </>
  );
}

// ------------------------------------------------------------ step 2: verify

const CHECKS: Array<{ tone: OrbTone; Icon: typeof FileText; title: string; body: string; review: boolean }> = [
  { tone: "green", Icon: SealCheck, title: "Splashz review", body: "A Splashz admin checks your shop, usually within 1 working day", review: true },
  { tone: "blue", Icon: FileText, title: "Business documents", body: "Your SSM certificate", review: false },
  { tone: "violet", Icon: IdentificationCard, title: "Owner identity", body: "Checked by a licensed verification partner", review: false },
];

function verifyHeading(app: MyApplication | null): string {
  if (!app) return "Splashz checks every shop";
  if (app.status === "pending") return `We're checking ${app.name}`;
  if (app.status === "approved") return `${app.name} is approved`;
  if (app.status === "live") return `${app.name} is live`;
  return `${app.name} wasn't approved yet`;
}

/**
 * Verify (step 2): the live state of the Splash review once the owner has
 * sent their details. Reads the application with a proof already in this tab,
 * so it never asks to sign; signed out it shows how the review works.
 */
export function VerifyReview() {
  const { me } = useMyShop();
  const app = me?.application ?? null;
  const reviewChip = app ? REVIEW_CHIP[app.status] : "In place";

  return (
    <>
      <GlassCard className="flex flex-col gap-2 p-5" aria-live="polite">
        <h2 className="text-[20px] font-bold leading-tight">{verifyHeading(app)}</h2>
        <p className="text-[15px] text-sub">A Splashz admin approves every shop before it appears in Shops on Splashz.</p>
        {app?.status === "rejected" ? <FixAndSendAgain app={app} /> : null}
      </GlassCard>

      <ul data-rise aria-label="Checks" className="glass flex flex-col divide-y divide-line">
        {CHECKS.map(({ tone, Icon, title, body, review }) => (
          <li key={title} className="flex items-center gap-3 px-4 py-3">
            <Orb tone={tone} size="md">
              <Icon size={20} weight="fill" />
            </Orb>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">{title}</span>
              <span className="block text-[13px] text-sub">{body}</span>
            </span>
            {review ? <Chip tone={app?.status === "pending" || app?.status === "rejected" ? "gold" : "teal"}>{reviewChip}</Chip> : <Chip tone="gold">Coming soon</Chip>}
          </li>
        ))}
      </ul>

      {app?.status === "pending" ? (
        <p data-rise className="px-1 text-[14px] font-semibold">
          You can build your menu while we review.
        </p>
      ) : null}
    </>
  );
}

/** A status chip on the For business screen, when this tab already has a wallet proof. No signing prompt. */
export function MyShopChip() {
  const { me } = useMyShop();
  const app = me?.application ?? null;
  if (!app) return null;
  return (
    <p className="flex flex-wrap items-center gap-2 text-[14px]">
      <Chip tone={app.status === "pending" || app.status === "rejected" ? "gold" : "teal"}>{OWNER_STATUS[app.status].label}</Chip>
      <span className="min-w-0 truncate font-semibold">{app.name}</span>
    </p>
  );
}
