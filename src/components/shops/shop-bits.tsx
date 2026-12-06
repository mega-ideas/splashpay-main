import Link from "next/link";
import { Bread, BowlFood, CaretRight, Coffee, Cake, CookingPot, ForkKnife, Storefront } from "@phosphor-icons/react/dist/ssr";
import { Orb } from "@/components/glass/orb";
import { shopSubtitle, type ShopListItem } from "@/lib/shops";
import { publicConfig } from "@/lib/config";

// Server-safe pieces for Shops on Splash (Phosphor's SSR build, so they
// render in server and client components alike).

const SHOP_ICON = { cafe: Coffee, restaurant: ForkKnife, mamak: CookingPot, bakery: Bread } as const;
const ITEM_ICON = { coffee: Coffee, bread: Bread, cake: Cake, bowl: BowlFood } as const;

export function ShopIcon({ category, size = 26 }: { category: string; size?: number }) {
  const Icon = SHOP_ICON[category as keyof typeof SHOP_ICON] ?? Storefront;
  return <Icon size={size} weight="fill" />;
}

export function ItemIcon({ name, size = 22 }: { name: string; size?: number }) {
  const Icon = ITEM_ICON[name as keyof typeof ITEM_ICON] ?? ForkKnife;
  return <Icon size={size} weight="fill" />;
}

export function Chip({ tone, children }: { tone: "teal" | "gold" | "neutral"; children: React.ReactNode }) {
  const color = tone === "neutral" ? "var(--text-sub)" : `var(--${tone}-text)`;
  return (
    <span
      className="inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold"
      style={{ background: `var(--chip-${tone}-bg)`, color }}
    >
      {children}
    </span>
  );
}

/** Who the demo shop is for. "Devnet" only where it really runs on devnet. */
export function demoAudience(): string {
  return publicConfig.cluster === "devnet" ? "Devnet · for judges and testers" : "For judges and testers";
}

/** One row in Shops on Splash. A demo shop always carries its label. */
export function ShopRow({ shop }: { shop: ShopListItem }) {
  return (
    <Link data-rise href={`/shops/${shop.slug}`} className="glass press flex items-center gap-3 p-3.5">
      <Orb tone={shop.isDemo ? "teal" : "gold"} size="lg">
        <ShopIcon category={shop.category} />
      </Orb>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{shop.name}</span>
        <span className="block truncate text-[13px] text-sub">{shopSubtitle(shop)}</span>
        <span className="mt-1.5 flex flex-wrap gap-1.5">
          {shop.takesOrders ? <Chip tone="teal">Order at the table</Chip> : <Chip tone="neutral">Not taking orders yet</Chip>}
          {shop.isDemo ? <Chip tone="gold">Demo shop by Move Labs</Chip> : null}
          {shop.isDemo ? <Chip tone="neutral">{demoAudience()}</Chip> : null}
        </span>
      </span>
      <CaretRight size={18} aria-hidden="true" className="shrink-0 text-sub" />
    </Link>
  );
}
