"use client";

import { useRef } from "react";
import { useReducedMotion } from "motion/react";
import { ContactlessPayment } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";

export type CardColor = "clean" | "electric" | "lime" | "midnight" | "coral";

/**
 * The Splashz Card art: a concept with sample data (D51). Nothing here is a
 * real card: "Sample" stays at the top right and the number and name are
 * placeholders. The diagonal sheen follows the pointer with a small tilt
 * (±8°); under reduced motion the card stays flat and still.
 *
 * `color` picks a card-colour token (the gradients arrive with "Design your
 * card"); until then the card follows the theme's --card-bg. The NFT slot on
 * the right middle is left empty for now.
 */
export function CardArt({ color, nftImageUrl: _nftImageUrl = null, className }: { color?: CardColor; nftImageUrl?: string | null; className?: string }) {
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
        aria-label="Splashz Card concept, sample card ending 4821"
        onPointerMove={tilt}
        onPointerLeave={reset}
        className="relative w-full overflow-hidden rounded-[22px] text-white"
        style={{
          aspectRatio: "1.586",
          background,
          boxShadow: "inset 0 1px 0 rgba(255,255,255,.4), var(--card-shadow)",
          transform: reduce ? undefined : "rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))",
          transition: "transform .5s cubic-bezier(.22,1,.36,1)",
          transformStyle: "preserve-3d",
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
        <span aria-hidden="true" className="absolute left-5 top-[17px] text-[23px] font-bold tracking-[-0.04em]">
          splashz
        </span>
        <span aria-hidden="true" className="absolute right-5 top-[21px] text-[12px] font-semibold opacity-85">
          Sample
        </span>
        <span
          aria-hidden="true"
          className="absolute left-5 top-[41%] h-[30px] w-10 rounded-[7px]"
          style={{ background: "linear-gradient(135deg,#E5E7EB,#9CA3AF)", boxShadow: "inset 0 0 0 1px rgba(0,0,0,.15)" }}
        />
        <ContactlessPayment size={24} className="absolute left-[70px] top-[41%] translate-y-[3px] opacity-80" aria-hidden="true" />
        {/* Right middle: NFT slot ("Design your card", phase 6). Empty for now. */}
        <span aria-hidden="true" className="tabular absolute bottom-[18px] left-5 text-[15px] font-medium tracking-[.12em]">
          •••• 4821
        </span>
        <span aria-hidden="true" className="absolute bottom-[17px] right-5 text-[12px] opacity-85">
          SAMPLE NAME
        </span>
      </div>
    </div>
  );
}
