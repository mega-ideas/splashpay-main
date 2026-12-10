import Link from "next/link";
import {
  Briefcase,
  ChartLineUp,
  Coins,
  Compass,
  CreditCard,
  DownloadSimple,
  Palette,
  PaperPlaneTilt,
  QrCode,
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

export const metadata = { title: "More" };

// Every part of the app that exists, in one place (canvas More). Nothing here
// is "Soon": what isn't built isn't listed (Me → What's next says what is
// planned). Split the table appears only when SPLIT_ENABLED is on.
interface Item {
  label: string;
  href: string;
  tone: OrbTone;
  Icon: typeof Wallet;
}

function sections(split: boolean): Array<{ title: string; items: Item[] }> {
  return [
    {
      title: "Money",
      items: [
        { label: "Add", href: "/add", tone: "gold", Icon: DownloadSimple },
        { label: "Send", href: "/send", tone: "blue", Icon: PaperPlaneTilt },
        { label: "Receive", href: "/receive", tone: "green", Icon: QrCode },
        { label: "Recipients", href: "/recipients", tone: "violet", Icon: Users },
        { label: "Cash out", href: "/cash-out", tone: "teal", Icon: ArrowCircleUp },
        { label: "Assets", href: "/assets", tone: "ink", Icon: Coins },
      ],
    },
    {
      title: "Pay and order",
      items: [
        { label: "Scan", href: "/scan", tone: "gold", Icon: QrCode },
        { label: "Shops", href: "/shops", tone: "teal", Icon: Storefront },
        { label: "Zeke", href: "/zeke", tone: "violet", Icon: Robot },
        ...(split ? [{ label: "Split bill", href: "/split", tone: "pink" as const, Icon: UsersThree }] : []),
      ],
    },
    {
      title: "Earn",
      items: [
        { label: "Explore", href: "/grow/explore", tone: "green", Icon: Compass },
        { label: "Trade", href: "/trade", tone: "blue", Icon: ChartLineUp },
        { label: "Business", href: "/business", tone: "gold", Icon: Briefcase },
      ],
    },
    {
      title: "You",
      items: [
        { label: "Me", href: "/me", tone: "teal", Icon: UserCircle },
        { label: "Security", href: "/me/security", tone: "green", Icon: ShieldCheck },
        { label: "Theme", href: "/me/theme", tone: "ink", Icon: Palette },
        { label: "Splashz Card", href: "/card", tone: "ink", Icon: CreditCard },
      ],
    },
  ];
}

function Tile({ item }: { item: Item }) {
  return (
    <Link data-tile href={item.href} className="press flex min-h-[92px] flex-col items-center gap-1.5 rounded-2xl px-1 pt-1.5 text-center" aria-label={item.label}>
      <Orb tone={item.tone} size="lg">
        <item.Icon size={24} weight="fill" />
      </Orb>
      <span className="text-[12px] font-medium leading-tight">{item.label}</span>
    </Link>
  );
}

export default function Page() {
  const SECTIONS = sections(featureOn("split"));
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
