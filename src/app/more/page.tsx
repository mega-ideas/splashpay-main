import Link from "next/link";
import {
  ArrowsLeftRight,
  Briefcase,
  ChartBar,
  ChartLine,
  ChartLineUp,
  Coins,
  Compass,
  CreditCard,
  Gift,
  DownloadSimple,
  Palette,
  PaperPlaneTilt,
  PiggyBank,
  QrCode,
  Receipt,
  Robot,
  ShieldCheck,
  Storefront,
  UserCircle,
  Users,
  UsersThree,
  Wallet,
  ArrowCircleUp,
} from "@/components/icons";
import { SubPage } from "@/components/shell/sub-page";
import { StaggerTiles } from "@/components/motion/stagger-tiles";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { featureOn } from "@/server/flags";
import { ArtAtHeight } from "@/components/blueprint/blueprint-art";
import type { ArtName } from "@/lib/blueprint-assets";
import { ZekeArt } from "@/components/zeke/zeke-art";
import type { ArtName as ZekeArtName } from "@/lib/zeke-art";

export const metadata = { title: "More" };

// Every part of the app that exists, in one place (canvas More). Nothing here
// is "Soon": what isn't built isn't listed (Me → What's next says what is
// planned). Split the table appears only when SPLIT_ENABLED is on.
//
// The one exception is the Concepts section, which appears only when
// CONCEPTS_ENABLED is on. Those tiles lead to design-only screens that say so
// on arrival (src/lib/concepts.ts), and the section is named so nobody reads
// them as working features. With the flag off there is no section and no
// route, which is the default.
interface Item {
  label: string;
  href: string;
  tone: OrbTone;
  Icon: typeof Wallet;
  /** An illustration in place of the icon tile. A section half-illustrated
      reads as a mistake, so it is all or none - every tile in a section
      carries art, or none of them does. All five sections now do. */
  art?: ArtName;
  /** Zeke's own drawing, for Zeke's own tile. The Blueprint set has a figure
      under "zeke-hero", but it is not the robot the Zeke screen shows, and a
      tile labelled Zeke must not introduce a second character. */
  zeke?: ZekeArtName;
}

function sections(split: boolean, concepts: boolean): Array<{ title: string; items: Item[] }> {
  return [
    {
      title: "Money",
      items: [
        { label: "Add", href: "/add", tone: "gold", Icon: DownloadSimple, art: "add-money" },
        { label: "Send", href: "/send", tone: "blue", Icon: PaperPlaneTilt, art: "send" },
        { label: "Receive", href: "/receive", tone: "green", Icon: QrCode, art: "receive" },
        { label: "Recipients", href: "/recipients", tone: "violet", Icon: Users, art: "social-payment" },
        { label: "Cash out", href: "/cash-out", tone: "teal", Icon: ArrowCircleUp, art: "cash-out" },
        { label: "Assets", href: "/assets", tone: "ink", Icon: Coins, art: "portfolio" },
      ],
    },
    {
      title: "Pay and order",
      items: [
        { label: "Scan", href: "/scan", tone: "gold", Icon: QrCode, art: "scan" },
        { label: "Shops", href: "/shops", tone: "teal", Icon: Storefront, art: "scene-merchant" },
        { label: "Zeke", href: "/zeke", tone: "violet", Icon: Robot, zeke: "zeke-wave" },
        ...(split ? [{ label: "Split bill", href: "/split", tone: "pink" as const, Icon: UsersThree, art: "bill-split" as const }] : []),
      ],
    },
    {
      title: "Earn",
      items: [
        { label: "Explore", href: "/grow/explore", tone: "green", Icon: Compass, art: "earn" },
        { label: "Markets", href: "/market", tone: "violet", Icon: ChartLine, art: "market" },
        { label: "Trade", href: "/trade", tone: "blue", Icon: ChartLineUp, art: "screen-trade" },
        { label: "Business", href: "/business", tone: "gold", Icon: Briefcase, art: "orders" },
      ],
    },
    {
      title: "You",
      items: [
        { label: "Me", href: "/me", tone: "teal", Icon: UserCircle, art: "settings" },
        { label: "Security", href: "/me/security", tone: "green", Icon: ShieldCheck, art: "security" },
        { label: "Theme", href: "/me/theme", tone: "ink", Icon: Palette, art: "theme-picker" },
        { label: "Splashz Card", href: "/card", tone: "ink", Icon: CreditCard, art: "card" },
      ],
    },
    ...(concepts
      ? [{
          title: "Concepts",
          items: [
            { label: "Transfer", href: "/transfer", tone: "violet" as const, Icon: ArrowsLeftRight, art: "transfer" as const },
            { label: "Savings", href: "/savings", tone: "green" as const, Icon: PiggyBank, art: "savings" as const },
            { label: "Bills", href: "/bills", tone: "blue" as const, Icon: Receipt, art: "bills" as const },
            { label: "Rewards", href: "/rewards", tone: "pink" as const, Icon: Gift, art: "rewards" as const },
            { label: "ETFs", href: "/etfs", tone: "teal" as const, Icon: ChartBar, art: "etf" as const },
            { label: "Spot", href: "/spot", tone: "gold" as const, Icon: Coins, art: "spot" as const },
          ],
        }]
      : []),
  ];
}

function Tile({ item }: { item: Item }) {
  return (
    <Link data-tile href={item.href} className="press flex min-h-[92px] flex-col items-center gap-1.5 rounded-2xl px-1 pt-1.5 text-center" aria-label={item.label}>
      {item.art || item.zeke ? (
        // A fixed square, so a portrait piece and a landscape one leave every
        // tile the same height and the grid keeps its rows.
        <span className="grid h-[58px] w-[58px] place-items-center" aria-hidden="true">
          {item.zeke ? <ZekeArt name={item.zeke} width={46} /> : <ArtAtHeight name={item.art!} height={54} />}
        </span>
      ) : (
        <Orb tone={item.tone} size="lg">
          <item.Icon size={24} weight="fill" />
        </Orb>
      )}
      <span className="text-[12px] font-medium leading-tight">{item.label}</span>
    </Link>
  );
}

export default function Page() {
  const SECTIONS = sections(featureOn("split"), featureOn("concepts"));
  return (
    <SubPage title="More" back="/">
      {/* Sections rise in turn (SubPage); each section's tiles then settle in, 30 ms apart. */}
      {SECTIONS.map((s, index) => (
        <section key={s.title} data-rise aria-labelledby={`more-${s.title}`}>
          <h2 id={`more-${s.title}`} className="mb-2 px-1 text-[17px] font-bold tracking-tight">
            {s.title}
          </h2>
          <StaggerTiles section={index} className="grid grid-cols-4 gap-y-2 px-2 py-3">
            {s.items.map((item) => (
              <Tile key={item.label} item={item} />
            ))}
          </StaggerTiles>
        </section>
      ))}
      <p data-rise className="px-1 text-center text-[13px] text-sub">
        Splashz never holds your money.
      </p>
    </SubPage>
  );
}
