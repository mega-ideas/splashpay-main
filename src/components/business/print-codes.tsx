"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Printer } from "@phosphor-icons/react";
import { SubPage } from "@/components/shell/sub-page";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { Skeleton, useMyShop } from "@/components/business/owner-session";
import { qrSvg } from "@/components/business/table-codes";
import { cachedWalletProof } from "@/lib/client/wallet-proof";
import { TAKEAWAY_TABLE, shopPageLink, tableLink } from "@/lib/shops";

// Paper is white, so the sheet is dark on white in both themes (like the QR
// codes themselves). In print only the sheet shows, edge to edge: first the
// "Splashz accepted here" door sticker on its own page, then the table codes.
const PRINT_CSS = `
@media print {
  @page { margin: 12mm; }
  html, body { background: white !important; }
  .app-frame { max-width: none !important; }
  header { display: none !important; }
  .print-sheet, .print-sheet ul { gap: 8mm !important; }
}
`;

const noSubscribe = () => () => {};

export function PrintCodes({ appUrl, tables, demo }: { appUrl: string; tables: number; demo: { slug: string } | null }) {
  const { address, me, loaded } = useMyShop();
  const app = me?.application ?? null;
  // Signed in, but this tab hasn't confirmed the wallet: the owner's own shop
  // can't load, so the example shows. Say so, and where to confirm.
  const confirmed = useSyncExternalStore(noSubscribe, () => cachedWalletProof(address) !== null, () => false);
  const needsConfirm = Boolean(address) && !confirmed;
  const target = app ? { slug: app.slug, name: app.name, example: false } : demo ? { slug: demo.slug, name: "Demo shop by Move Labs", example: true } : null;
  const slug = target?.slug ?? null;
  const [codes, setCodes] = useState<{ slug: string; svg: Record<string, string>; door: string | null } | null>(null);
  const labels = [...Array.from({ length: tables }, (_, i) => String(i + 1)), TAKEAWAY_TABLE];

  useEffect(() => {
    if (!slug) return;
    let live = true;
    const want = [...Array.from({ length: tables }, (_, i) => String(i + 1)), TAKEAWAY_TABLE];
    // The door sticker opens the shop's public page on the same site as the table codes.
    Promise.all([qrSvg(shopPageLink(appUrl, slug)), Promise.all(want.map((t) => qrSvg(tableLink(appUrl, slug, t)).then((svg) => [t, svg] as const)))])
      .then(([door, pairs]) => live && setCodes({ slug, svg: Object.fromEntries(pairs), door }))
      .catch(() => live && setCodes({ slug, svg: {}, door: null }));
    return () => {
      live = false;
    };
  }, [appUrl, slug, tables]);

  const svg = codes && codes.slug === slug ? codes.svg : {};
  const door = codes && codes.slug === slug ? codes.door : null;
  const ready = slug !== null && Boolean(door) && labels.every((t) => svg[t]);

  return (
    <SubPage title="Print table codes" back="/business/shop/tables" zeke={false}>
      <style>{PRINT_CSS}</style>
      <div data-rise className="flex flex-col gap-2 print:hidden">
        <p className="px-1 text-[14px] text-sub">
          {target
            ? target.example
              ? needsConfirm
                ? `Example sheet for ${target.name}. To print your own codes, confirm your wallet on the tables step first.`
                : `Example sheet for ${target.name}. Yours appears here once you've sent your shop's details.`
              : `A door sticker, ${tables} table ${tables === 1 ? "code" : "codes"} and 1 takeaway code for ${target.name}. Each table code opens your menu at that table inside Splashz.${
                  app && app.status !== "live" ? " They start working once your shop is approved and live." : ""
                }`
            : "There's no shop to print codes for yet. Send your shop's details first."}
        </p>
        {target?.example && needsConfirm ? (
          <PillLink href="/business/shop/tables" variant="secondary" size="lg">
            Confirm your wallet
          </PillLink>
        ) : null}
        {target ? (
          <PillButton size="lg" onClick={() => window.print()} disabled={!ready}>
            <Printer size={20} weight="fill" />
            Print
          </PillButton>
        ) : null}
      </div>

      {address && !loaded ? (
        <Skeleton h={320} />
      ) : target ? (
        <div className="print-sheet flex flex-col gap-3">
          <section
            aria-label="Door sticker"
            className="flex break-inside-avoid flex-col items-center gap-2 rounded-2xl border border-line bg-white px-6 py-5 text-center text-black print:break-after-page"
          >
            <span className="text-[26px] font-bold leading-tight tracking-tight">Splashz accepted here</span>
            <span className="w-full truncate text-[15px] font-semibold">{target.name}</span>
            <div
              className="aspect-square w-[62%] overflow-hidden"
              role="img"
              aria-label="QR code for your shop's page"
              data-href={shopPageLink(appUrl, target.slug)}
              dangerouslySetInnerHTML={door ? { __html: door } : undefined}
            />
            <span className="text-[13px]">Scan to see the menu. Order and pay at your table with Splashz.</span>
          </section>
          <ul aria-label="Codes to print" className="grid grid-cols-2 gap-3">
            {labels.map((t) => {
              const name = t === TAKEAWAY_TABLE ? "Takeaway" : `Table ${t}`;
              return (
                <li key={t} className="flex break-inside-avoid flex-col items-center gap-1.5 rounded-2xl border border-line bg-white p-3 text-center text-black">
                  <span className="w-full truncate text-[13px] font-semibold">{target.name}</span>
                  <span className="text-[20px] font-bold leading-tight">{name}</span>
                  <div
                    className="aspect-square w-full overflow-hidden"
                    role="img"
                    aria-label={`QR code for ${name.toLowerCase()}`}
                    data-href={tableLink(appUrl, target.slug, t)}
                    dangerouslySetInnerHTML={svg[t] ? { __html: svg[t] } : undefined}
                  />
                  <span className="text-[12px]">Scan to order and pay · Splashz</span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </SubPage>
  );
}
