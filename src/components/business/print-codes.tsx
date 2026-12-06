"use client";

import { useEffect, useState } from "react";
import { Printer } from "@phosphor-icons/react";
import { SubPage } from "@/components/shell/sub-page";
import { PillButton } from "@/components/glass/pill-button";
import { Skeleton, useMyShop } from "@/components/business/owner-session";
import { qrSvg } from "@/components/business/table-codes";
import { TAKEAWAY_TABLE, tableLink } from "@/lib/shops";

// Paper is white, so the sheet is dark on white in both themes (like the QR
// codes themselves). In print only the sheet shows, edge to edge.
const PRINT_CSS = `
@media print {
  @page { margin: 12mm; }
  html, body { background: white !important; }
  .app-frame { max-width: none !important; }
  header { display: none !important; }
  .print-sheet { gap: 8mm !important; }
}
`;

export function PrintCodes({ appUrl, tables, demo }: { appUrl: string; tables: number; demo: { slug: string } | null }) {
  const { address, me, loaded } = useMyShop();
  const app = me?.application ?? null;
  const target = app ? { slug: app.slug, name: app.name, example: false } : demo ? { slug: demo.slug, name: "Demo shop by Move Labs", example: true } : null;
  const slug = target?.slug ?? null;
  const [codes, setCodes] = useState<{ slug: string; svg: Record<string, string> } | null>(null);
  const labels = [...Array.from({ length: tables }, (_, i) => String(i + 1)), TAKEAWAY_TABLE];

  useEffect(() => {
    if (!slug) return;
    let live = true;
    const want = [...Array.from({ length: tables }, (_, i) => String(i + 1)), TAKEAWAY_TABLE];
    Promise.all(want.map((t) => qrSvg(tableLink(appUrl, slug, t)).then((svg) => [t, svg] as const)))
      .then((pairs) => live && setCodes({ slug, svg: Object.fromEntries(pairs) }))
      .catch(() => live && setCodes({ slug, svg: {} }));
    return () => {
      live = false;
    };
  }, [appUrl, slug, tables]);

  const svg = codes && codes.slug === slug ? codes.svg : {};
  const ready = slug !== null && labels.every((t) => svg[t]);

  return (
    <SubPage title="Print table codes" back="/business/shop/tables">
      <style>{PRINT_CSS}</style>
      <div data-rise className="flex flex-col gap-2 print:hidden">
        <p className="px-1 text-[14px] text-sub">
          {target
            ? target.example
              ? `Example sheet for ${target.name}. Yours appears here once you've sent your shop's details.`
              : `${tables} table ${tables === 1 ? "code" : "codes"} and 1 takeaway code for ${target.name}. Each opens your menu at that table inside Splash Pay.`
            : "There's no shop to print codes for yet. Send your shop's details first."}
        </p>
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
        <ul aria-label="Codes to print" className="print-sheet grid grid-cols-2 gap-3">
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
                <span className="text-[12px]">Scan to order and pay · Splash Pay</span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </SubPage>
  );
}
