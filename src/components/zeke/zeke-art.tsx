import Image from "next/image";
import { ART, type ArtName } from "@/lib/zeke-art";
import { cn } from "@/lib/cn";

/**
 * One drawing from the Zeke set (a pose, a sticker or a guide card) shown up
 * to `width` CSS pixels wide and never wider than its box. Decorative: the
 * words beside it carry the meaning.
 */
export function ZekeArt({ name, width, className, priority }: { name: ArtName; width: number; className?: string; priority?: boolean }) {
  const a = ART[name];
  return (
    <Image
      src={a.src}
      alt=""
      width={a.w}
      height={a.h}
      sizes={`${width * 2}px`}
      priority={priority}
      draggable={false}
      aria-hidden="true"
      className={cn("select-none", className)}
      style={{ width, maxWidth: "100%", height: "auto" }}
    />
  );
}
