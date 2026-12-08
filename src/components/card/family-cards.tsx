"use client";

import { useState } from "react";
import { CaretDown, Plus, Snowflake, UsersThree } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { Switch } from "@/components/me/switch";
import { formatRinggit } from "@/lib/money";
import { cn } from "@/lib/cn";

// Family cards (supplementary cards), a concept with sample data like the rest
// of Card (D51). A parent would fund each card from their own wallet, set a
// monthly limit, see every payment and freeze it. Nothing here is real: no
// names or ID are stored, and the figures are fixed samples in sen.

interface SampleSpend {
  place: string;
  sen: bigint;
  when: string;
}
interface SampleMember {
  id: string;
  label: string;
  limitSen: bigint;
  spentSen: bigint;
  spends: SampleSpend[];
}

const SAMPLE_FAMILY: SampleMember[] = [
  {
    id: "a",
    label: "Sample child A",
    limitSen: 30_000n,
    spentSen: 8_640n,
    spends: [
      { place: "School canteen", sen: 650n, when: "Today" },
      { place: "Bookshop", sen: 2_490n, when: "Yesterday" },
      { place: "Bus fare", sen: 200n, when: "Mon" },
    ],
  },
  {
    id: "b",
    label: "Sample child B",
    limitSen: 50_000n,
    spentSen: 31_250n,
    spends: [
      { place: "Kopi café", sen: 1_280n, when: "Today" },
      { place: "Phone top-up", sen: 3_000n, when: "Sat" },
    ],
  },
];

function Member({ m }: { m: SampleMember }) {
  const [open, setOpen] = useState(false);
  const [frozen, setFrozen] = useState(false);
  // Whole-number percentage of the limit used, from integer sen.
  const pct = m.limitSen > 0n ? Number((m.spentSen * 100n) / m.limitSen) : 0;
  return (
    <li className="border-t border-line first:border-t-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="press flex min-h-16 w-full items-center gap-3 py-3 text-left"
      >
        <Orb tone={frozen ? "ink" : "violet"} size="md">
          {frozen ? <Snowflake size={20} weight="bold" /> : <UsersThree size={20} weight="fill" />}
        </Orb>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">{m.label}</span>
          <span className="block text-[12.5px] text-sub">
            {frozen ? "Frozen · " : ""}
            {formatRinggit(m.spentSen)} of {formatRinggit(m.limitSen)} this month
          </span>
          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full" style={{ background: "var(--well-strong)" }} aria-hidden="true">
            <span className="block h-full rounded-full" style={{ width: `${Math.min(pct, 100)}%`, background: "var(--accent)" }} />
          </span>
        </span>
        <CaretDown size={16} className={cn("shrink-0 motion-safe:transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open ? (
        <div className="pb-3">
          <ul aria-label={`${m.label}: sample spending`} className="rounded-2xl px-3" style={{ background: "var(--surface-2)" }}>
            {m.spends.map((s, i) => (
              <li key={s.place} className={cn("flex min-h-11 items-center gap-2 text-[14px]", i > 0 && "border-t border-line")}>
                <span className="min-w-0 flex-1 truncate">{s.place}</span>
                <span className="text-[12px] text-sub">{s.when}</span>
                <span className="tabular w-[72px] text-right font-semibold">{formatRinggit(s.sen)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-1 flex items-center gap-2">
            <span className="flex-1 text-[14px]">Freeze this card</span>
            <Switch checked={frozen} onChange={setFrozen} label={`Freeze ${m.label}'s card (sample)`} />
          </div>
        </div>
      ) : null}
    </li>
  );
}

export function FamilyCards() {
  return (
    <section data-rise aria-labelledby="family-title" className="flex flex-col gap-2">
      <div className="flex items-center justify-between px-1">
        <h2 id="family-title" className="text-[17px] font-bold tracking-tight">
          Family cards
        </h2>
        <span className="rounded-[8px] px-1.5 py-0.5 text-[11px] font-semibold" style={{ background: "var(--well-strong)", color: "var(--text-sub)" }}>
          Concept
        </span>
      </div>
      <p className="px-1 text-[13.5px] text-sub">
        Give your children their own card, funded from your wallet. Set a monthly limit, see what they spend and freeze it any time.
      </p>
      <GlassCard rise={false} className="px-3.5">
        <ul>
          {SAMPLE_FAMILY.map((m) => (
            <Member key={m.id} m={m} />
          ))}
        </ul>
      </GlassCard>
      <button
        type="button"
        disabled
        className="flex min-h-12 items-center justify-center gap-2 rounded-full border border-dashed border-line text-[15px] font-semibold text-sub"
      >
        <Plus size={18} weight="bold" aria-hidden="true" />
        Add a family card · coming soon
      </button>
    </section>
  );
}
