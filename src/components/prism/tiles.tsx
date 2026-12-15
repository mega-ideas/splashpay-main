"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "@/components/icons";
import { BLUEPRINT_ART, type ArtName } from "@/lib/blueprint-assets";
import { cn } from "@/lib/cn";
import { motion, useReducedMotion } from "motion/react";

/**
 * The Prism container set (D45 restyle, 13 Dec 2026).
 *
 * Four pieces carry the whole look, and every screen that uses them gets the
 * same rhythm for free:
 *
 *   Eyebrow      a numbered, letterspaced label above a heading
 *   PrismTitle   the heading itself - heavy, tight, ending in a full stop
 *   SectionHead  a bold section title with an accent link opposite it
 *   PrismTile    a pastel card with the illustration off its bottom corner
 *   ActionTile   a white card: illustration above, bold label below
 *
 * The illustrations are the Blueprint set already in the repo, not new art,
 * so nothing here adds a byte to the download that the Discover row was not
 * already fetching.
 */

export type TileTone = "lime" | "violet" | "peach" | "mint" | "blue";

/** "01 / GROW". `n` is the position in its own group, not a global counter. */
export function Eyebrow({ n, children, className, "aria-hidden": hidden }: { n?: number; children: React.ReactNode; className?: string; "aria-hidden"?: boolean }) {
  return (
    <p aria-hidden={hidden} className={cn("text-[11.5px] font-extrabold uppercase tracking-[0.14em]", className)}>
      {n !== undefined ? <span aria-hidden="true">{String(n).padStart(2, "0")} / </span> : null}
      {children}
    </p>
  );
}

/**
 * The display heading. The full stop is deliberate and part of the reference:
 * it makes the heading read as a statement rather than a label, which is why
 * callers pass "Your overview." and not "Your overview".
 */
export function PrismTitle({ id, children, className }: { id?: string; children: React.ReactNode; className?: string }) {
  return (
    <h1 id={id} className={cn("text-[34px] font-bold leading-[1.02] tracking-[-0.04em]", className)}>
      {children}
    </h1>
  );
}

/** A section title with its "See all"-style link on the right. */
export function SectionHead({ id, title, href, cta }: { id: string; title: string; href?: string; cta?: string }) {
  return (
    <div className="flex items-end justify-between gap-3 px-1">
      <h2 id={id} className="text-[21px] font-bold tracking-[-0.03em]">
        {title}
      </h2>
      {href && cta ? (
        <Link href={href} className="press -my-2 flex min-h-11 shrink-0 items-center gap-1 text-[14px] font-bold text-accent">
          {cta}
          <ArrowUpRight size={14} weight="bold" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

/**
 * One pastel tile. The illustration is decorative - `alt=""` - because the
 * title and body already say what the tile is; a second reading of the same
 * thing is noise on a screen reader. It is also `aria-hidden` on the arrow,
 * which is a picture of the link the whole card already is.
 */
export function PrismTile({
  href,
  kicker,
  title,
  body,
  art,
  tone,
  className,
}: {
  href: string;
  kicker: string;
  title: string;
  body: string;
  art: ArtName;
  tone: TileTone;
  className?: string;
}) {
  const a = BLUEPRINT_ART[art];
  return (
    <Link href={href} className={cn("press prism-tile", className)} style={{ ["--tile-bg" as string]: `var(--tile-${tone})` }}>
      {/* These tiles are parallel choices - Yield, Exchange, Vaults - not
          steps in a sequence, so the "01 /" that used to sit in front of
          each category counted them for no reason and made a grid of
          options read like instructions. The category word stays: it says
          what kind of thing the tile is, which the title does not.
          Decorative, because the category repeats in the title's own words,
          so a link here is named by its title and body alone. */}
      <Eyebrow className="opacity-70" aria-hidden>
        {kicker}
      </Eyebrow>
      <span className="mt-1.5 block max-w-[86%] text-[17.5px] font-bold leading-[1.15] tracking-[-0.025em]">{title}</span>
      {/* The illustration owns the bottom-right corner, so the body is capped
          short of it. Two lines fit above the art even at 320px; keep bodies
          to about 24 characters so they never need a third. */}
      <span className="mt-1 block max-w-[64%] text-[12px] leading-[1.25]" style={{ color: "var(--tile-sub)" }}>
        {body}
      </span>
      <span className="tile-go mt-auto" aria-hidden="true">
        <ArrowUpRight size={16} weight="bold" style={{ color: "var(--tile-ink)" }} />
      </span>
      <span className="art-bleed" aria-hidden="true">
        <Image src={a.src} alt="" width={a.w} height={a.h} className="tile-art" />
      </span>
    </Link>
  );
}

/** A white money-action card: illustration above, bold label below. */
const FLOAT = [
  { dur: 3.4, delay: 0, lift: 5 },
  { dur: 4.3, delay: 0.5, lift: 4 },
  { dur: 3.9, delay: 0.2, lift: 6 },
  { dur: 4.7, delay: 0.8, lift: 4.5 },
];

/**
 * The art never stops moving. The four periods above are deliberately uneven,
 * so the row drifts out of step within a few seconds and never pulses as a
 * block - the "randomly moving" read. Hovering or holding one lifts it clear
 * of that drift and sets it down again on release.
 *
 * There is no GIF behind this. The Blueprint set is stills, so the motion is
 * the transform: nothing extra to download, sharp at any size, and it stops
 * dead under prefers-reduced-motion, which a GIF could not do.
 */
export function ActionTile({ href, art, label, i = 0, className }: { href: string; art: ArtName; label: string; i?: number; className?: string }) {
  const a = BLUEPRINT_ART[art];
  const reduce = useReducedMotion();
  const f = FLOAT[i % FLOAT.length]!;
  return (
    <motion.div whileTap={reduce ? undefined : { scale: 0.94 }} transition={{ type: "spring", stiffness: 520, damping: 30 }}>
      <Link href={href} className={cn("press prism-action", className)}>
        <motion.span
          className="block"
          animate={reduce ? undefined : { y: [0, -f.lift, 0], rotate: [0, i % 2 === 0 ? 2.2 : -2.2, 0] }}
          transition={reduce ? undefined : { duration: f.dur, delay: f.delay, repeat: Infinity, ease: "easeInOut" }}
          whileHover={reduce ? undefined : { y: -9, scale: 1.1, transition: { type: "spring", stiffness: 420, damping: 18 } }}
        >
          <Image src={a.src} alt="" width={a.w} height={a.h} className="h-[46px] w-auto" aria-hidden="true" />
        </motion.span>
        <span className="text-[12.5px] font-bold tracking-[-0.01em]">{label}</span>
      </Link>
    </motion.div>
  );
}
