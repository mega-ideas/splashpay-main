"use client";

import { useState } from "react";
import { GraduationCap, Lightning } from "@phosphor-icons/react";
import { Sheet } from "@/components/glass/sheet";
import { Orb } from "@/components/glass/orb";
import { setTradeLevel, useTradeLevel, type TradeLevel } from "@/lib/client/trade-level";
import { cn } from "@/lib/cn";

const CHOICES: Array<{
  level: TradeLevel;
  title: string;
  body: string;
  tone: "green" | "violet";
  Icon: typeof Lightning;
}> = [
  {
    level: "new",
    title: "I'm new to futures",
    body: "Start with spot: buy and hold coins, no leverage.",
    tone: "green",
    Icon: GraduationCap,
  },
  {
    level: "experienced",
    title: "I've traded futures before",
    body: "I know leverage, liquidation and funding fees.",
    tone: "violet",
    Icon: Lightning,
  },
];

/** The one-time question on the first visit to Trade. Change it later from Trade's Home. */
export function LevelGate() {
  const level = useTradeLevel();
  return <LevelSheet open={level === null} onClose={() => {}} dismissible={false} />;
}

export function LevelSheet({ open, onClose, dismissible = true }: { open: boolean; onClose: () => void; dismissible?: boolean }) {
  const current = useTradeLevel();
  const [picked, setPicked] = useState<TradeLevel | null>(null);
  const choose = (l: TradeLevel) => {
    setPicked(l);
    setTradeLevel(l);
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Your trading experience" dismissible={dismissible}>
      <div className="flex flex-col gap-4">
        <div>
          <h3 className="text-[22px] font-bold leading-tight tracking-tight">Before you trade</h3>
          <p className="mt-1.5 text-[15px] text-sub">How much experience do you have with futures? We&apos;ll only ask once.</p>
        </div>
        <div role="radiogroup" aria-label="Trading experience" className="flex flex-col gap-2.5">
          {CHOICES.map(({ level, title, body, tone, Icon }) => {
            const on = (picked ?? current) === level;
            return (
              <button
                key={level}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => choose(level)}
                className={cn("press flex min-h-[72px] items-center gap-3 rounded-[20px] border-2 p-3.5 text-left", on ? "border-[var(--accent)]" : "border-line")}
                style={{ background: "var(--surface)" }}
              >
                <Orb tone={tone} size="md">
                  <Icon size={22} weight="fill" />
                </Orb>
                <span className="min-w-0">
                  <span className="block text-[16px] font-semibold">{title}</span>
                  <span className="block text-[13.5px] text-sub">{body}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </Sheet>
  );
}
