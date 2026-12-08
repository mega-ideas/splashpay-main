"use client";

import { useState } from "react";
import { ArrowSquareOut, Warning } from "@phosphor-icons/react";
import { Sheet } from "@/components/glass/sheet";
import { Orb } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { PERPS_URL } from "@/lib/market";
import { cn } from "@/lib/cn";

export const PERPS_RISKS = [
  "Perpetual futures use leverage and funding fees, so they're not Shariah-compliant.",
  "Trade at your own risk. Leverage can wipe out your whole deposit in minutes, and your position can be closed automatically (liquidated).",
  "Trade perpetuals only if you have experience, and never with your savings.",
  "Not regulated in Malaysia. Splashz can't help if something goes wrong.",
];

/**
 * The perps entry is a warning and a link out. Splashz offers no perps: the
 * trade happens in Jupiter Perps, an external exchange, and only after the
 * person ticks that they understand the risk.
 */
export function PerpsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [agree, setAgree] = useState(false);
  const close = () => {
    setAgree(false);
    onClose();
  };
  return (
    <Sheet open={open} onClose={close} title="You're leaving Splashz">
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <Orb tone="red" size="md">
            <Warning size={22} weight="fill" />
          </Orb>
          <div>
            <h3 className="text-[20px] font-bold leading-tight tracking-tight">You&apos;re leaving Splashz</h3>
            <p className="mt-1.5 text-[14px] text-sub">
              Perpetual futures open in <strong className="text-ink">Jupiter Perps</strong>, an external app. Splashz doesn&apos;t run, check or protect
              these trades.
            </p>
          </div>
        </div>

        <ul className="flex flex-col gap-2 rounded-2xl p-4" style={{ background: "var(--chip-red-bg)" }}>
          {PERPS_RISKS.map((r) => (
            <li key={r} className="flex gap-2 text-[14px]">
              <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--red-text)]" aria-hidden="true" />
              <span>{r}</span>
            </li>
          ))}
        </ul>

        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-[14px]">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--btn-primary)]" />
          <span>I understand how perpetual futures work and that I could lose all the money I put in.</span>
        </label>

        <div className="flex gap-2.5">
          <PillButton variant="secondary" size="lg" className="flex-1" onClick={close}>
            Stay here
          </PillButton>
          {agree ? (
            <a
              href={PERPS_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={close}
              className={cn("press btn-primary inline-flex min-h-14 flex-[1.5] items-center justify-center gap-2 rounded-full px-6 text-[17px] font-semibold")}
            >
              Continue
              <ArrowSquareOut size={18} aria-hidden="true" />
            </a>
          ) : (
            <PillButton size="lg" className="flex-[1.5]" disabled>
              Continue
            </PillButton>
          )}
        </div>
      </div>
    </Sheet>
  );
}
