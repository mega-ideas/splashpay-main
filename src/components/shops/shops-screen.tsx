"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { MagnifyingGlass, Storefront, WarningCircle } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { ShopRow } from "@/components/shops/shop-bits";
import { ShareLinkButton } from "@/components/shops/share-link";
import { publicConfig } from "@/lib/config";
import { useJson } from "@/lib/client/hooks";
import { categoryLabel, filterShops, presentCategories, shopCountLine, type ShopsResponse } from "@/lib/shops";
import { cn } from "@/lib/cn";

export function ShopsScreen({ near }: { near: string | null }) {
  const res = useJson<ShopsResponse>(near ? `/api/shops?near=${encodeURIComponent(near)}` : "/api/shops");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);

  const all = useMemo(() => res.data?.shops ?? [], [res.data]);
  const categories = useMemo(() => presentCategories(all), [all]);
  const shown = useMemo(() => filterShops(all, { query, category }), [all, query, category]);

  return (
    <>
      <label data-rise className="glass flex items-center gap-2 px-4" style={{ borderRadius: 999 }}>
        <MagnifyingGlass size={20} className="text-sub" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search shops or food"
          aria-label="Search shops or food"
          autoComplete="off"
          className="min-h-12 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-sub"
        />
      </label>

      {categories.length > 1 ? (
        <div data-rise role="radiogroup" aria-label="Kind of shop" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          {[null, ...categories].map((c) => {
            const on = category === c;
            return (
              <button
                key={c ?? "all"}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setCategory(c)}
                className={cn("press min-h-11 shrink-0 whitespace-nowrap rounded-full px-4 text-[14px] font-semibold", on ? "btn-primary" : "btn-secondary")}
              >
                {c ? categoryLabel(c, true) : "All"}
              </button>
            );
          })}
        </div>
      ) : null}

      {res.error && !res.data ? (
        <GlassCard role="alert" className="flex flex-col items-start gap-3 p-5">
          <Orb tone="red" size="md">
            <WarningCircle size={22} weight="fill" />
          </Orb>
          <p className="text-[16px] font-semibold">Couldn&apos;t load shops</p>
          <p className="text-[14px] text-sub">{res.error}</p>
          <PillButton variant="secondary" onClick={res.reload}>
            Try again
          </PillButton>
        </GlassCard>
      ) : res.loading ? (
        <div aria-busy="true" className="flex flex-col gap-3">
          <p className="sr-only" role="status">
            Loading shops…
          </p>
          {[0, 1].map((i) => (
            <div key={i} data-testid="shop-skeleton" className="glass flex items-center gap-3 p-3.5" aria-hidden="true">
              <span className="h-[58px] w-[58px] shrink-0 rounded-full bg-surface-2" />
              <span className="flex flex-1 flex-col gap-2">
                <span className="h-4 w-2/3 rounded-full bg-surface-2" />
                <span className="h-3 w-1/2 rounded-full bg-surface-2" />
              </span>
            </div>
          ))}
        </div>
      ) : res.data && res.data.count === 0 ? (
        <GlassCard className="flex flex-col items-start gap-3 p-5">
          <Orb tone="gold" size="lg">
            <Storefront size={28} weight="fill" />
          </Orb>
          <p className="text-[18px] font-bold">{near ? `No shops on Splashz in ${near} yet` : "No shops on Splashz yet"}</p>
          <p className="text-[14px] text-sub">Shops appear here once they join and a Splashz admin approves them.</p>
          {near ? (
            <PillLink variant="secondary" href="/shops">
              Show all shops
            </PillLink>
          ) : null}
        </GlassCard>
      ) : res.data ? (
        <>
          <p data-rise className="px-1 text-[14px] text-sub" role="status">
            {shopCountLine(res.data.count, res.data.near)}
          </p>
          {shown.length > 0 ? (
            <ul aria-label="Shops" className="flex flex-col gap-3">
              {shown.map((s) => (
                <li key={s.slug}>
                  <ShopRow shop={s} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-1 text-[15px]">
              No shops match{query.trim() ? <> &ldquo;{query.trim()}&rdquo;</> : " that filter"}.
            </p>
          )}
        </>
      ) : null}

      <section data-rise className="rounded-[20px] border border-dashed border-line p-4 text-center">
        <h2 className="text-[15px] font-semibold">Don&apos;t see your favourite shop?</h2>
        <p className="mt-1 text-[13px] text-sub">Send them a link. Setting up takes about 10 minutes.</p>
        <ShareLinkButton
          url={`${publicConfig.appUrl.replace(/\/+$/, "")}/business`}
          title="Splashz for business"
          text="Take Splashz at your shop. Setting up takes about 10 minutes."
          label="Invite a shop"
          variant="primary"
          className="mt-3"
        />
      </section>

      <p data-rise className="px-1 text-center text-[12px] text-faint">
        Splashz never holds your money. Shops are paid straight to their own wallet.{" "}
        <Link href="/scan" className="font-semibold text-teal underline-offset-2 hover:underline">
          Scan a table QR
        </Link>
      </p>
    </>
  );
}
