"use client";

import { useState } from "react";
import { Compass } from "@/components/icons";
import { Sheet } from "@/components/glass/sheet";
import { Row } from "@/components/me/me-list";

/**
 * What Splashz plans next (round 1, D52, D53, D57). One plain list and no
 * buttons: nothing here can be tapped into, and no dates are promised.
 */
export const WHATS_NEXT = ["Split the table", "Pay from Earn", "Verify once", "Zeke's allowance", "Splashz Card", "Swap"] as const;

export const WHATS_NEXT_NOTE = "Dates aren't set. We'll tell you in the app when each one is ready.";

export function WhatsNextRow() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Row onClick={() => setOpen(true)} tone="violet" icon={<Compass size={20} weight="fill" />} title="What's next" hint="What we're building" />
      <Sheet open={open} onClose={() => setOpen(false)} title="What's next">
        <p className="text-[14px] text-sub">What Splashz is building next, in no particular order.</p>
        <ul className="mt-3 flex flex-col" aria-label="Planned">
          {WHATS_NEXT.map((item, i) => (
            <li key={item} className={i > 0 ? "border-t border-line py-3 text-[16px] font-semibold" : "py-3 text-[16px] font-semibold"}>
              {item}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[14px] text-sub">{WHATS_NEXT_NOTE}</p>
      </Sheet>
    </>
  );
}
