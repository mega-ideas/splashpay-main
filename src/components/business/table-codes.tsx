"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Minus, Plus } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { PillButton } from "@/components/glass/pill-button";
import { tableLink } from "@/lib/shops";

const MIN = 1;
const MAX = 20;
const STEP = "press btn-secondary grid h-11 w-11 shrink-0 place-items-center rounded-full disabled:pointer-events-none disabled:opacity-45";

/**
 * The table-QR step. The count is purely local (nothing is saved). With the
 * demo shop present, the codes are real: each is that shop's menu link at a
 * table, the same link /scan understands.
 */
export function TableCodes({ appUrl, demo }: { appUrl: string; demo: { slug: string } | null }) {
  const [tables, setTables] = useState(8);
  const [codes, setCodes] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!demo) return;
    let live = true;
    const want = Array.from({ length: tables }, (_, i) => i + 1);
    Promise.all(
      want.map((n) =>
        QRCode.toString(tableLink(appUrl, demo.slug, n), { type: "svg", margin: 1, errorCorrectionLevel: "M" }).then((svg) => [n, svg] as const),
      ),
    )
      .then((pairs) => {
        if (live) setCodes(Object.fromEntries(pairs));
      })
      .catch(() => {
        if (live) setCodes({});
      });
    return () => {
      live = false;
    };
  }, [appUrl, demo, tables]);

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

      {demo ? (
        <section data-rise aria-labelledby="codes-heading" className="flex flex-col gap-2">
          <h2 id="codes-heading" className="px-1 text-[14px] text-sub">
            Real codes for Demo shop by Move Labs. Each code opens the menu at that table inside Splash Pay.
          </h2>
          <ul aria-label="Table QR codes" className="grid grid-cols-2 gap-3">
            {Array.from({ length: tables }, (_, i) => i + 1).map((n) => (
              <li key={n} className="glass flex flex-col items-center gap-2 p-3">
                {/* QR codes stay dark on white in both themes so phones can read them. */}
                <div
                  className="aspect-square w-full overflow-hidden rounded-xl bg-white p-1.5"
                  role="img"
                  aria-label={`QR code for table ${n}`}
                  data-href={tableLink(appUrl, demo.slug, n)}
                  dangerouslySetInnerHTML={codes[n] ? { __html: codes[n] } : undefined}
                />
                <span className="text-[13px] font-semibold">Splash Pay · Table {n}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p data-rise className="px-1 text-[14px] text-sub">
          Each code opens your menu at that table inside Splash Pay.
        </p>
      )}

      <div data-rise className="flex flex-col items-center gap-1.5">
        <PillButton disabled variant="secondary" size="lg">
          Download {tables + 1} codes to print
        </PillButton>
        <span className="text-[13px] text-sub">Printing codes is coming soon</span>
      </div>
    </>
  );
}
