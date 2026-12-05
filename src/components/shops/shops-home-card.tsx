"use client";

import Link from "next/link";
import { CaretRight, Storefront } from "@phosphor-icons/react";
import { Orb } from "@/components/glass/orb";
import { useJson } from "@/lib/client/hooks";
import type { ShopsResponse } from "@/lib/shops";

/** Home's "Shops on Splash" card, with the real count from /api/shops. */
export function ShopsHomeCard() {
  const res = useJson<ShopsResponse>("/api/shops");
  const line = res.data ? (res.data.count === 1 ? "1 shop on Splash" : `${res.data.count} shops on Splash`) : "Cafés that take Splash Pay";
  return (
    <Link data-rise href="/shops" className="glass press flex items-center gap-3 p-4">
      <Orb tone="gold" size="md">
        <Storefront size={20} weight="fill" />
      </Orb>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-bold leading-tight">Shops on Splash</span>
        <span className="block text-[13px] text-sub">{line}</span>
      </span>
      <CaretRight size={18} aria-hidden="true" className="shrink-0 text-sub" />
    </Link>
  );
}
