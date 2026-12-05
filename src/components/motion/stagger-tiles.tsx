"use client";

import { useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { GlassCard } from "@/components/glass/glass-card";
import { GSAP_EASE } from "@/lib/motion";
import { MORE_TILES, MOTION_OK, moreTilesDelay } from "./action-motion";

/**
 * A card of tiles that settle in one after another, just after their section
 * rises (the page's RiseIn handles the section itself). Children opt in with
 * `data-tile`. Tiles are never hidden by CSS, so they stay visible if this
 * doesn't run; under reduced motion it doesn't.
 */
export function StaggerTiles({
  section,
  className,
  children,
}: {
  /** The section's position on the page, so later sections start later. */
  section: number;
  className?: string;
  children: React.ReactNode;
}) {
  const scope = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const tiles = gsap.utils.toArray<HTMLElement>("[data-tile]", scope.current);
        if (tiles.length === 0) return;
        // Land on each tile's own opacity ("Soon" tiles rest dimmed).
        const rest = tiles.map((el) => Number(getComputedStyle(el).opacity) || 1);
        // The tiles' own press transition would smear GSAP's frames; pause it.
        gsap.set(tiles, { transition: "none" });
        gsap.fromTo(
          tiles,
          { opacity: 0, y: MORE_TILES.y, scale: 0.96 },
          {
            opacity: (i: number) => rest[i] ?? 1,
            y: 0,
            scale: 1,
            duration: MORE_TILES.duration,
            ease: GSAP_EASE.enter,
            delay: moreTilesDelay(section),
            stagger: MORE_TILES.stagger,
            clearProps: "all",
          },
        );
      });
      return () => mm.revert();
    },
    { scope, dependencies: [section] },
  );

  return (
    <GlassCard ref={scope} rise={false} className={className}>
      {children}
    </GlassCard>
  );
}
