"use client";

import { useState } from "react";
import { Snowflake } from "@phosphor-icons/react";
import { CardDesigner } from "@/components/card/card-designer";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { Switch } from "@/components/me/switch";

/**
 * The card with its freeze switch (concept, D51). The switch only changes this
 * sample card on this screen: there's no real card, so nothing is frozen and
 * nothing is saved.
 */
export function CardConcept() {
  const [frozen, setFrozen] = useState(false);
  return (
    <>
      <CardDesigner frozen={frozen} />
      <GlassCard data-rise className="px-3.5">
        <div className="flex min-h-16 items-center gap-3 py-2">
          <Orb tone="blue" size="md">
            <Snowflake size={20} weight="bold" />
          </Orb>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">{frozen ? "Card frozen" : "Freeze card"}</span>
            <span className="block text-[12.5px] text-sub">
              {frozen ? "Payments would be declined until you unfreeze. Sample only." : "Stop payments in a tap, unfreeze any time. Sample only."}
            </span>
          </span>
          <Switch checked={frozen} onChange={setFrozen} label="Freeze card (sample)" />
        </div>
        <p role="status" className="sr-only">
          {frozen ? "Sample card frozen" : ""}
        </p>
      </GlassCard>
    </>
  );
}
