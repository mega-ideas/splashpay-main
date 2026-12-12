import Link from "next/link";
import { CaretRight, Clock, CreditCard, Info } from "@/components/icons";
import { Amount } from "@/components/glass/amount";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { RiseIn } from "@/components/glass/rise";
import { CardConcept } from "@/components/card/card-concept";
import { FamilyCards } from "@/components/card/family-cards";
import { TabHeader } from "@/components/shell/tab-header";
import { featureOn } from "@/server/flags";

export const metadata = { title: "Card" };

// Sample figures for the concept (D51). Nothing is issued, lent or owed.
const SAMPLE_SPENT_SEN = 46_670n;
const SAMPLE_LIMIT_LEFT_SEN = 9_240n;

function SampleChip() {
  return (
    <span className="rounded-[8px] px-1.5 py-0.5 text-[11px] font-semibold" style={{ background: "var(--well-strong)", color: "var(--text-sub)" }}>
      Sample
    </span>
  );
}

export default function Page() {
  // The details screen is a concept too, so it only appears with the rest of
  // them (CONCEPTS_ENABLED). Off, there is no row and no route to reach.
  const details = featureOn("concepts");
  return (
    <RiseIn className="flex flex-col gap-3.5">
      <TabHeader title="Card" />

      <p
        data-rise
        role="note"
        className="flex items-center gap-[7px] rounded-[14px] px-3 py-2 text-[12.5px] font-[550]"
        style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
      >
        <Info size={16} weight="bold" className="shrink-0" aria-hidden="true" />
        Concept with sample data. Splashz Card isn&apos;t available.
      </p>

      <CardConcept />

      <div data-rise className="grid grid-cols-2 gap-2.5">
        <GlassCard rise={false} className="p-3.5">
          <p className="flex items-center justify-between gap-1 text-[13px] font-medium text-sub">
            Spent this month <SampleChip />
          </p>
          <Amount sen={SAMPLE_SPENT_SEN} className="mt-1.5 text-[30px] leading-[1.1]" />
        </GlassCard>
        <GlassCard rise={false} className="p-3.5">
          <p className="flex items-center justify-between gap-1 text-[13px] font-medium text-sub">
            Limit left <SampleChip />
          </p>
          <Amount sen={SAMPLE_LIMIT_LEFT_SEN} className="mt-1.5 text-[30px] leading-[1.1]" />
        </GlassCard>
      </div>

      <GlassCard data-rise className="px-3.5" aria-disabled="true">
        <div className="flex min-h-16 items-center gap-3 py-3">
          <Orb tone="ink" size="md">
            <Clock size={20} weight="fill" />
          </Orb>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-[15px] font-semibold">
              Top up from Earn when low
              <span className="rounded-[8px] px-1.5 py-0.5 text-[11px] font-semibold" style={{ background: "var(--well-strong)", color: "var(--text-sub)" }}>
                Concept
              </span>
            </span>
            <span className="block text-[12.5px] text-sub">Optional. It would spend from your own wallet</span>
          </span>
          {/* Off and disabled: a concept, nothing to switch on. */}
          <span
            role="switch"
            aria-checked="false"
            aria-disabled="true"
            aria-label="Top up from Earn when low (concept, off)"
            className="relative h-[30px] w-[50px] shrink-0 rounded-full opacity-60"
            style={{ background: "var(--well-strong)" }}
          >
            <span className="absolute left-[3px] top-[3px] h-6 w-6 rounded-full bg-white" style={{ boxShadow: "0 2px 6px rgba(0,0,0,.2)" }} />
          </span>
        </div>
      </GlassCard>

      {details ? (
        <GlassCard data-rise className="px-3.5">
          <Link href="/card/details" className="press flex min-h-16 items-center gap-3 py-3">
            <Orb tone="ink" size="md">
              <CreditCard size={20} weight="fill" />
            </Orb>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[15px] font-semibold">
                Card details
                <span className="rounded-[8px] px-1.5 py-0.5 text-[11px] font-semibold" style={{ background: "var(--well-strong)", color: "var(--text-sub)" }}>
                  Concept
                </span>
              </span>
              <span className="block text-[12.5px] text-sub">Number, freeze and limits, if there were a card</span>
            </span>
            <CaretRight size={18} className="shrink-0 text-sub" aria-hidden="true" />
          </Link>
        </GlassCard>
      ) : null}

      <FamilyCards />

      <p data-rise className="px-1.5 text-[12px] leading-relaxed text-sub">
        A real card would need a one-time ID check (Verify once).
      </p>

      <p data-rise className="px-1.5 text-[12px] leading-relaxed text-sub">
        Splashz is a non-custodial interface: it doesn&apos;t lend, set rates or hold your assets.
      </p>
    </RiseIn>
  );
}
