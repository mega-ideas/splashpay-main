import Image from "next/image";
import { ART } from "@/lib/zeke-art";
import { cn } from "@/lib/cn";

const SIZES = { xs: 24, sm: 36, md: 44, lg: 58, xl: 96 } as const;

export type ZekeMood = "calm" | "happy" | "listening" | "thinking";

/**
 * Zeke's head from the drawn set (public/art/zeke). Calm by default, and
 * blinks now and then: a second render with closed eyes sits on top and the
 * CSS flips it on for a moment. `happy` is the smiling render.
 *
 * Two moods were added on 14 Dec so Zeke is doing something while you wait
 * rather than sitting still beside a spinner: `listening` leans in and
 * breathes with the microphone open, `thinking` rocks gently while a draft is
 * being worked out. Both are CSS on the same drawing - no new art, nothing
 * loaded, and nothing moves at all under prefers-reduced-motion. Blinking
 * keeps running underneath, because a face that stops blinking looks switched
 * off.
 *
 * Decorative unless given a label.
 */
export function ZekeFace({
  size = "sm",
  mood = "calm",
  label,
  className,
}: {
  size?: keyof typeof SIZES;
  mood?: ZekeMood;
  label?: string;
  className?: string;
}) {
  const px = SIZES[size];
  const head = ART[mood === "happy" ? "zeke-head-happy" : "zeke-head"];
  const blink = ART["zeke-head-blink"];
  return (
    <span
      className={cn("zeke-face shrink-0", className)}
      style={{ width: px, height: px }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-zeke-face={mood}
    >
      <Image src={head.src} alt="" width={head.w} height={head.h} sizes={`${px * 2}px`} draggable={false} />
      {mood === "happy" ? null : (
        <Image className="zeke-face-blink" src={blink.src} alt="" width={blink.w} height={blink.h} sizes={`${px * 2}px`} draggable={false} />
      )}
    </span>
  );
}
