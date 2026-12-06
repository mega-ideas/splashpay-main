"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Minus, Plus, Printer } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { PillLink } from "@/components/glass/pill-button";
import { MAX_TABLES as MAX, MIN_TABLES as MIN, TAKEAWAY_TABLE, tableLink } from "@/lib/shops";

const STEP = "press btn-secondary grid h-11 w-11 shrink-0 place-items-center rounded-full disabled:pointer-events-none disabled:opacity-45";

/** The QR code for one link, as SVG markup: dark on white so phones read it in both themes. */
export function qrSvg(link: string): Promise<string> {
  return QRCode.toString(link, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
}

/**
 * Table QR codes plus one takeaway code for the counter. Each is a shop's
 * menu link at a table, the same link /scan understands: the owner's own shop
 * once they've sent their details, otherwise the labelled demo shop as an
 * example. The count stays on this phone (`onTables`).
 */
export function TableCodes({
  appUrl,
  demo = null,
  shop = null,
  initial = 8,
  tables: controlled,
  onTables,
}: {
  appUrl: string;
  demo?: { slug: string } | null;
  /** The owner's own shop. `live: false` says the codes start working once it's live. */
  shop?: { slug: string; label: string; live?: boolean } | null;
  initial?: number;
  /** Controlled count (e.g. from the set-up draft); otherwise local, starting at `initial`. */
  tables?: number;
  onTables?: (n: number) => void;
}) {
  const clamp = (n: number) => Math.min(MAX, Math.max(MIN, Math.round(n) || MIN));
  const [local, setTablesState] = useState(clamp(initial));
  const tables = controlled === undefined ? local : clamp(controlled);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const target = shop ?? (demo ? { slug: demo.slug, label: "Demo shop by Move Labs" } : null);
  const slug = target?.slug ?? null;
  const setTables = (f: (t: number) => number) => {
    const n = clamp(f(tables));
    setTablesState(n);
    onTables?.(n);
  };

  useEffect(() => {
    if (!slug) return;
    let live = true;
    const want: Array<string> = [...Array.from({ length: tables }, (_, i) => String(i + 1)), TAKEAWAY_TABLE];
    Promise.all(want.map((t) => qrSvg(tableLink(appUrl, slug, t)).then((svg) => [t, svg] as const)))
      .then((pairs) => {
        if (live) setCodes(Object.fromEntries(pairs));
      })
      .catch(() => {
        if (live) setCodes({});
      });
    return () => {
      live = false;
    };
  }, [appUrl, slug, tables]);

  return (
    <>
      <GlassCard className="flex items-center gap-3 p-4">
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold">Tables</span>
          <span className="block text-[13px] text-sub">Plus 1 takeaway QR for the counter</span>
        </span>
        <div role="group" aria-label="Number of tables" className="flex items-center gap-2">
          <button type="button" className={STEP} aria-label="One table fewer" disabled={tables <= MIN} onClick={() => setTables((t) => Math.max(MIN, t - 1))}>
            <Minus size={18} weight="bold" />
          </button>
          <output aria-live="polite" aria-label="Tables" className="tabular w-8 text-center text-[20px] font-bold">
            {tables}
          </output>
          <button type="button" className={STEP} aria-label="One table more" disabled={tables >= MAX} onClick={() => setTables((t) => Math.min(MAX, t + 1))}>
            <Plus size={18} weight="bold" />
          </button>
        </div>
      </GlassCard>

      {target ? (
        <section data-rise aria-labelledby="codes-heading" className="flex flex-col gap-2">
          <h2 id="codes-heading" className="px-1 text-[14px] text-sub">
            {shop
              ? `Your codes for ${shop.label}. Each code opens your menu at that table inside Splash Pay.${shop.live === false ? " They start working once your shop is approved and live." : ""}`
              : "Example: real codes for Demo shop by Move Labs. Each code opens the menu at that table inside Splash Pay. Yours appear here once you've sent your details."}
          </h2>
          <ul aria-label="Table QR codes" className="grid grid-cols-2 gap-3">
            {[...Array.from({ length: tables }, (_, i) => String(i + 1)), TAKEAWAY_TABLE].map((t) => {
              const name = t === TAKEAWAY_TABLE ? "Takeaway" : `Table ${t}`;
              return (
                <li key={t} className="glass flex flex-col items-center gap-2 p-3">
                  {/* QR codes stay dark on white in both themes so phones can read them. */}
                  <div
                    className="aspect-square w-full overflow-hidden rounded-xl bg-white p-1.5"
                    role="img"
                    aria-label={`QR code for ${name.toLowerCase()}`}
                    data-href={tableLink(appUrl, target.slug, t)}
                    dangerouslySetInnerHTML={codes[t] ? { __html: codes[t] } : undefined}
                  />
                  <span className="text-[13px] font-semibold">Splash Pay · {name}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <p data-rise className="px-1 text-[14px] text-sub">
          Each code opens your menu at that table inside Splash Pay. Yours appear here once you&apos;ve sent your details.
        </p>
      )}

      {target ? (
        <PillLink data-rise href={`/business/shop/tables/print?tables=${tables}`} variant="secondary" size="lg">
          <Printer size={20} weight="fill" />
          Print {tables + 1} codes
        </PillLink>
      ) : null}
    </>
  );
}
