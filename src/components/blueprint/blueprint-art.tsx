import Image from "next/image";
import { BLUEPRINT_ART, BLUEPRINT_MARKS, type ArtName, type MarkName } from "@/lib/blueprint-assets";
import { cn } from "@/lib/cn";

/**
 * One illustration from the Splashz Blueprint set, drawn up to `width` CSS
 * pixels wide and never wider than its box. Decorative by default: the words
 * beside it carry the meaning, so it takes an empty alt unless one is given.
 *
 * This is the still. `AnimatedArt` is the one that can move.
 */
export function BlueprintArt({
  name,
  width,
  alt,
  className,
  priority,
}: {
  name: ArtName;
  width: number;
  /** Only when the picture says something the surrounding words don't. */
  alt?: string;
  className?: string;
  priority?: boolean;
}) {
  const a = BLUEPRINT_ART[name];
  return (
    <Image
      src={a.src}
      alt={alt ?? ""}
      width={a.w}
      height={a.h}
      // The CSS width: the browser multiplies by the screen's pixel ratio
      // itself, so doubling here would pick a smaller candidate on a 3x phone.
      sizes={`${width}px`}
      priority={priority}
      draggable={false}
      aria-hidden={alt ? undefined : "true"}
      className={cn("select-none", className)}
      style={{ width, maxWidth: "100%", height: "auto" }}
    />
  );
}

/**
 * The illustration that opens an empty screen or a sign-in gate.
 *
 * Every one is the same HEIGHT, not the same width: the set mixes portrait
 * (receive is 298x384) with landscape (spot is 384x344), so matching widths
 * would leave one piece towering over the next and every card a different
 * height. Fixing the height makes the whole family agree.
 */
export const ART_HERO_HEIGHT = 150;

/**
 * The art drawn to a given height, its width following the aspect.
 *
 * Reach for this over `BlueprintArt` wherever the art sits in a box of a
 * fixed height — a tile, a row, a grid cell. Sizing a portrait piece by
 * width makes it taller than the box and it spills onto whatever is below.
 */
export function ArtAtHeight({ name, height, className }: { name: ArtName; height: number; className?: string }) {
  const a = BLUEPRINT_ART[name];
  return <BlueprintArt name={name} width={Math.round(height * (a.w / a.h))} className={className} />;
}

export function ArtHero({ name, className }: { name: ArtName; className?: string }) {
  return <ArtAtHeight name={name} height={ART_HERO_HEIGHT} className={className} />;
}

/**
 * One of the approved marks, as SVG. DESIGN.md section 1 locks the consumer
 * mark to the angular Z with no dots.
 */
export function BlueprintMark({
  name = "mark",
  width,
  alt,
  className,
  priority,
}: {
  name?: MarkName;
  width: number;
  alt?: string;
  className?: string;
  priority?: boolean;
}) {
  const m = BLUEPRINT_MARKS[name];
  return (
    <Image
      src={m.src}
      alt={alt ?? ""}
      width={m.w}
      height={m.h}
      priority={priority}
      draggable={false}
      aria-hidden={alt ? undefined : "true"}
      className={cn("select-none", className)}
      style={{ width, maxWidth: "100%", height: "auto" }}
    />
  );
}
