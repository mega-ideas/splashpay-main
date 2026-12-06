import Link from "next/link";
import {
  ArrowsLeftRight,
  Briefcase,
  ChartLineUp,
  Coins,
  Compass,
  CreditCard,
  DownloadSimple,
  HandCoins,
  IdentificationCard,
  Palette,
  PaperPlaneTilt,
  QrCode,
  Receipt,
  Robot,
  Scales,
  ShieldCheck,
  Storefront,
  UserCircle,
  Users,
  UsersThree,
  Wallet,
  ArrowCircleUp,
} from "@phosphor-icons/react/dist/ssr";
import { SubPage } from "@/components/shell/sub-page";
import { StaggerTiles } from "@/components/motion/stagger-tiles";
import { Orb, type OrbTone } from "@/components/glass/orb";

export const metadata = { title: "More" };

// Every section of the app in one place (canvas More). Items without a route
// say "Soon" and aren't links; items whose route is a stub link to its
// "Coming soon" screen and carry the same label.
interface Item {
  label: string;
  href?: string;
  soon?: boolean;
  tone: OrbTone;
  Icon: typeof Wallet;
}

const SECTIONS: Array<{ title: string; items: Item[] }> = [
  {
    title: "Money",
    items: [
      { label: "Deposit", href: "/add", tone: "gold", Icon: DownloadSimple },
      { label: "Send", href: "/send", tone: "blue", Icon: PaperPlaneTilt },
      { label: "Receive", href: "/receive", tone: "green", Icon: QrCode },
      { label: "Recipients", href: "/recipients", tone: "violet", Icon: Users },
      { label: "Cash out", href: "/cash-out", tone: "teal", Icon: ArrowCircleUp },
      { label: "Assets", href: "/assets", tone: "ink", Icon: Coins },
      { label: "Swap", soon: true, tone: "pink", Icon: ArrowsLeftRight },
      { label: "Bills", soon: true, tone: "gold", Icon: Receipt },
    ],
  },
  {
    title: "Pay and order",
    items: [
      { label: "Scan", href: "/scan", tone: "gold", Icon: QrCode },
      { label: "Shops", href: "/shops", tone: "teal", Icon: Storefront },
      { label: "Zeke", href: "/zeke", tone: "violet", Icon: Robot },
      { label: "Split bill", soon: true, tone: "pink", Icon: UsersThree },
    ],
  },
  {
    title: "Grow",
    items: [
      { label: "Explore", href: "/grow/explore", tone: "green", Icon: Compass },
      { label: "Funds", href: "/grow/funds", soon: true, tone: "teal", Icon: Scales },
      { label: "Market", href: "/market", tone: "blue", Icon: ChartLineUp },
      { label: "Business", href: "/business", tone: "gold", Icon: Briefcase },
    ],
  },
  {
    title: "You",
    items: [
      { label: "Me", href: "/me", tone: "teal", Icon: UserCircle },
      { label: "Security", href: "/me/security", tone: "green", Icon: ShieldCheck },
      { label: "Appearance", href: "/me/appearance", tone: "ink", Icon: Palette },
      { label: "Verify once", href: "/me/verify", soon: true, tone: "blue", Icon: IdentificationCard },
      { label: "Splashz Card", href: "/card", soon: true, tone: "ink", Icon: CreditCard },
      { label: "Zeke's allowance", href: "/zeke/allowance", soon: true, tone: "violet", Icon: HandCoins },
    ],
  },
];

function Tile({ item }: { item: Item }) {
  const body = (
    <>
      <span className="relative">
        <Orb tone={item.tone} size="lg">
          <item.Icon size={24} weight="fill" />
        </Orb>
        {item.soon ? (
          <span
            className="absolute -right-2 -top-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold"
            style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)", boxShadow: "0 0 0 2px var(--surface)" }}
          >
            Soon
          </span>
        ) : null}
      </span>
      <span className="text-[12px] font-medium leading-tight">{item.label}</span>
    </>
  );
  const cls = "flex min-h-[92px] flex-col items-center gap-1.5 rounded-2xl px-1 pt-1.5 text-center";
  return item.href ? (
    <Link data-tile href={item.href} className={`press ${cls}`} aria-label={item.soon ? `${item.label}, coming soon` : item.label}>
      {body}
    </Link>
  ) : (
    <div data-tile className={`${cls} opacity-70`} aria-label={`${item.label}, coming soon`} role="group">
      {body}
    </div>
  );
}

export default function Page() {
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
