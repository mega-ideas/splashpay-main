"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Cards,
  ChartLineUp,
  CreditCard,
  House,
  Plant,
  QrCode,
  SquaresFour,
} from "@phosphor-icons/react";

/**
 * The desktop side rail: the same destinations as the floating bottom nav,
 * laid out down the left edge from 1024px up.
 *
 * It is not a second navigation. Every entry here points at a route the
 * bottom nav already reaches, so a screen can never be available on a laptop
 * and missing on a phone. CSS decides which of the two is on screen - the
 * rail is `display: none` below 1024px and the bottom nav is hidden above it -
 * so both are always in the DOM and the keyboard order stays stable.
 */

type Item = { href: string; label: string; Icon: typeof House; match: (p: string) => boolean };

// The same five the bottom bar carries, in the same order (15 Dec).
const MAIN: Item[] = [
  { href: "/", label: "Home", Icon: House, match: (p) => p === "/" },
  { href: "/market", label: "Market", Icon: ChartLineUp, match: (p) => p.startsWith("/market") },
  { href: "/scan", label: "Scan to pay", Icon: QrCode, match: (p) => p.startsWith("/scan") },
  { href: "/grow", label: "Earn", Icon: Plant, match: (p) => p.startsWith("/grow") },
  { href: "/card", label: "Card", Icon: CreditCard, match: (p) => p.startsWith("/card") },
];

// Trade and Collect left the bottom bar with the two-mode nav. They keep a
// rail entry here and their own tiles in More, so no route lost its way in.
const TRADE: Item[] = [{ href: "/trade", label: "Trade", Icon: SquaresFour, match: (p) => p === "/trade" }];

const COLLECT: Item = {
  href: "/trade/collectibles",
  label: "Collect",
  Icon: Cards,
  match: (p) => p.startsWith("/trade/collectibles"),
};

function Row({ item, path }: { item: Item; path: string }) {
  const active = item.match(path);
  const { Icon } = item;
  return (
    <Link href={item.href} aria-current={active ? "page" : undefined}>
      <Icon size={20} weight={active ? "fill" : "regular"} aria-hidden="true" />
      <span>{item.label}</span>
    </Link>
  );
}

export function SideRail({ collect = false }: { collect?: boolean }) {
  const path = usePathname() ?? "/";
  // `/m/` is the café table flow: a customer who scanned a QR, who has no app
  // navigation at all. The bottom nav stays away from it, so the rail does too.
  if (path.startsWith("/m/")) return null;
  const trade = collect ? [...TRADE, COLLECT] : TRADE;
  return (
    <nav className="side-rail" aria-label="Main">
      {MAIN.map((item) => (
        <Row key={item.href} item={item} path={path} />
      ))}
      <p className="rail-label">More</p>
      {trade.map((item) => (
        <Row key={item.href} item={item} path={path} />
      ))}
    </nav>
  );
}
