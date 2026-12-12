"use client";

import { useRef } from "react";
import { useReducedMotion } from "motion/react";
import { ContactlessPayment, Snowflake } from "@/components/icons";
import { SplashzMark } from "@/components/onboarding/splashz-mark";
import { cn } from "@/lib/cn";
import type { CardColor } from "@/lib/prefs";

export type { CardColor };

/**
 * The Splashz Card art: a concept with sample data (D51). Nothing here is a
 * real card: "Sample" stays at the top right and the number and name are
 * placeholders. The diagonal sheen follows the pointer with a small tilt
 * (±8°); under reduced motion the card stays flat and still.
 *
 * `color` picks a "Design your card" colour (D57); without one the card
 * follows the theme's --card-bg. `nftImageUrl` is the Helius CDN copy of an
 * NFT from the user's own wallet (D58), shown on the right middle with no
 * name, text or link. `frozen` greys the card and marks it Frozen (concept).
 */
export function CardArt({
  color,
  nftImageUrl = null,
  frozen = false,
  className,
}: {
  color?: CardColor | null;
  nftImageUrl?: string | null;
  frozen?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const card = useRef<HTMLDivElement>(null);
  const background = color ? `var(--card-${color}, var(--card-bg))` : "var(--card-bg)";

  function tilt(e: React.PointerEvent<HTMLDivElement>) {
    const el = card.current;
    if (!el || reduce) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5; // -0.5 … 0.5
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--rx", `${(-y * 16).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(x * 16).toFixed(2)}deg`);
    el.style.setProperty("--sx", `${(x * 40).toFixed(1)}%`);
  }

  function reset() {
    const el = card.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--sx", "-10%");
  }

  return (
    <div className={cn("[perspective:900px]", className)}>
      <div
        ref={card}
        role="img"
        aria-label={`Splashz Card concept, sample card ending 4821${frozen ? ", frozen" : ""}`}
        data-frozen={frozen || undefined}
        onPointerMove={tilt}
        onPointerLeave={reset}
        className="relative w-full overflow-hidden rounded-[22px] text-white"
        style={{
          aspectRatio: "1.586",
          background,
          boxShadow: "inset 0 1px 0 rgba(255,255,255,.4), var(--card-shadow)",
          transform: reduce ? undefined : "rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))",
          transition: "transform .5s cubic-bezier(.22,1,.36,1), filter .3s ease-out",
          transformStyle: "preserve-3d",
          filter: frozen ? "grayscale(.85) brightness(.9)" : undefined,
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[-40%]"
          style={{
            background: "linear-gradient(115deg, transparent 40%, rgba(255,255,255,.28) 50%, transparent 60%)",
            transform: reduce ? "translateX(-10%)" : "translateX(var(--sx, -10%))",
            transition: "transform .5s cubic-bezier(.22,1,.36,1)",
          }}
        />
        <span aria-hidden="true" className="absolute left-5 top-[14px] flex items-center gap-[9px]">
          <SplashzMark size={26} tone="inherit" />
          <span className="text-[23px] font-bold leading-none tracking-[-0.04em]">splashz</span>
        </span>
        <span aria-hidden="true" className="absolute right-4 top-[18px] rounded-full px-2 py-0.5 text-[12px] font-semibold text-white" style={{ background: "rgba(0,0,0,.45)" }}>
          Sample
        </span>
        <span
          aria-hidden="true"
          className="absolute left-5 top-[41%] h-[30px] w-10 rounded-[7px]"
          style={{ background: "linear-gradient(135deg,#E5E7EB,#9CA3AF)", boxShadow: "inset 0 0 0 1px rgba(0,0,0,.15)" }}
        />
        <ContactlessPayment size={24} className="absolute left-[70px] top-[41%] translate-y-[3px] opacity-80" aria-hidden="true" />
        {nftImageUrl ? (
          // The browser loads the CDN copy directly; our server never fetches it.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={nftImageUrl}
            alt=""
            aria-hidden="true"
            data-card-nft
            referrerPolicy="no-referrer"
            decoding="async"
            className="absolute right-5 top-1/2 aspect-square h-[30%] -translate-y-1/2 rounded-[12px] object-cover"
            style={{ boxShadow: "0 0 0 2px rgba(255,255,255,.3)" }}
          />
        ) : null}
        <span aria-hidden="true" className="tabular absolute bottom-[18px] left-5 text-[15px] font-medium tracking-[.12em]">
          •••• 4821
        </span>
        <span aria-hidden="true" className="absolute bottom-[17px] right-5 text-[12px] opacity-85">
          SAMPLE NAME
        </span>
        {frozen ? (
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-full px-3 py-1.5 text-[14px] font-semibold"
            style={{ background: "rgba(0,0,0,.55)" }}
          >
            <Snowflake size={16} weight="bold" />
            Frozen
          </span>
        ) : null}
      </div>
    </div>
  );
}
