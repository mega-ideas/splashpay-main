import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ForkKnife, Scan } from "@phosphor-icons/react/dist/ssr";
import { SubPage } from "@/components/shell/sub-page";
import { DemoShopBanner } from "@/components/shell/judge-chip";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillLink } from "@/components/glass/pill-button";
import { Chip, ItemIcon, ShopIcon } from "@/components/shops/shop-bits";
import { getListedShop } from "@/server/shops-directory";
import { shopSlugSchema, shopSubtitle } from "@/lib/shops";
import { formatRinggit } from "@/lib/money";
import { publicConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

async function load(slug: string) {
  if (!shopSlugSchema.safeParse(slug).success) return null;
  return getListedShop(slug);
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const found = await load(slug).catch(() => null);
  return { title: found ? found.shop.name : "Shop" };
}

export default async function ShopPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const found = await load(slug);
  if (!found) notFound();
  const { shop, menu } = found;
  const pays = publicConfig.cluster === "mainnet-beta" ? "Pay in USDC, the shop gets MYRC" : "Pay in devnet USDC";

  return (
    <SubPage title={shop.name} back="/shops">
      {shop.isDemo ? (
        <div data-rise>
          <DemoShopBanner />
        </div>
      ) : null}

      <GlassCard className="flex items-center gap-4 p-5">
        <Orb tone={shop.isDemo ? "teal" : "gold"} size="xl">
          <ShopIcon category={shop.category} size={40} />
        </Orb>
        <div className="min-w-0">
          <p className="text-[15px] text-sub">{shopSubtitle(shop)}</p>
          <p className="mt-1 text-[15px] font-semibold">{shop.takesOrders ? pays : "Not taking orders yet"}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {shop.takesOrders ? <Chip tone="teal">Order at the table</Chip> : null}
            {shop.isDemo ? <Chip tone="gold">Demo · try the flow</Chip> : null}
          </div>
        </div>
      </GlassCard>

      <section data-rise aria-labelledby="menu-heading" className="flex flex-col gap-2">
        <h2 id="menu-heading" className="px-1 text-[18px] font-bold">
          Menu
        </h2>
        {menu.length === 0 ? (
          <GlassCard rise={false} className="p-4 text-[15px] text-sub">
            This shop hasn&apos;t added its menu yet.
          </GlassCard>
        ) : (
          <ul aria-label={`${shop.name} menu`} className="glass divide-y divide-line overflow-hidden">
            {menu.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                <Orb tone="gold" size="md">
                  <ItemIcon name={m.icon} />
                </Orb>
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold">{m.name}</span>
                  {m.description ? <span className="block text-[13px] text-sub">{m.description}</span> : null}
                </span>
                <span className="tabular shrink-0 text-[16px] font-semibold">{formatRinggit(m.priceMyrSen)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div data-rise className="flex flex-col items-center gap-2 pt-2">
        <p className="text-[15px] font-semibold">At the shop?</p>
        <PillLink href="/scan" size="lg">
          <Scan size={22} weight="bold" />
          Scan the table QR
        </PillLink>
        {shop.isDemo && shop.takesOrders ? (
          // A demo has no table to scan: open table 1's menu on this phone.
          <PillLink href={`/m/${shop.slug}/t/1`} variant="secondary" size="lg">
            <ForkKnife size={22} weight="bold" />
            Open the menu
          </PillLink>
        ) : null}
        <p className="text-center text-[13px] text-sub">You order and pay at your table · pickup coming later</p>
      </div>
    </SubPage>
  );
}
