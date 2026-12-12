"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BLUEPRINT_ART, type ArtName } from "@/lib/blueprint-assets";
import { cn } from "@/lib/cn";

/**
 * How an illustration is allowed to move (MOTION.md):
 *
 * - `still`  never swaps. The default everywhere money is on screen.
 * - `loop`   plays while it is on screen and goes back to the still when it
 *            scrolls away, so nothing animates out of sight.
 * - `once`   plays on hover, focus or tap and returns to the still after
 *            `playFor` ms.
 *
 * Reduced motion wins over all three. So does a missing animated source: the
 * set ships a GIF only where it is light enough to fetch on demand, and
 * anything without one simply stays still.
 */
export type ArtMotion = "still" | "loop" | "once";

const REDUCED = "(prefers-reduced-motion: reduce)";

/**
 * One illustration from the Splashz Blueprint set that is allowed to move.
 *
 * The animated source is never part of the first load: the still renders, and
 * the GIF is fetched only when this actually starts playing. Decorative — the
 * words beside it carry the meaning.
 */
export function AnimatedArt({
  name,
  width,
  motion = "once",
  playFor = 2400,
  className,
}: {
  name: ArtName;
  width: number;
  motion?: ArtMotion;
  /** How long `once` plays before it settles back to the still. */
  playFor?: number;
  className?: string;
}) {
  const a = BLUEPRINT_ART[name];
  const animated = "gif" in a ? (a.gif as string) : undefined;

  const img = useRef<HTMLImageElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [broken, setBroken] = useState(false);
  const [reduced, setReduced] = useState(true); // still until the client says otherwise

  const canMove = Boolean(animated) && !broken && !reduced;

  useEffect(() => {
    const mq = window.matchMedia(REDUCED);
    const read = () => setReduced(mq.matches);
    read();
    mq.addEventListener("change", read);
    return () => mq.removeEventListener("change", read);
  }, []);

  const stop = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    if (img.current) img.current.src = a.src;
  }, [a.src]);

  const play = useCallback(
    (settleAfter?: number) => {
      if (!canMove || !img.current || !animated) return;
      clearTimeout(timer.current);
      img.current.src = animated;
      if (settleAfter) timer.current = setTimeout(stop, settleAfter);
    },
    [canMove, animated, stop],
  );

  // Back to the still whenever motion is switched off mid-session, and never
  // leave a timer running past unmount.
  useEffect(() => {
    if (!canMove) stop();
    return () => clearTimeout(timer.current);
  }, [canMove, stop]);

  // `loop` plays only while it is on screen.
  useEffect(() => {
    const el = img.current;
    if (motion !== "loop" || !canMove || !el) return;
    const io = new IntersectionObserver(
      ([e]) => (e?.isIntersecting ? play() : stop()),
      { rootMargin: "80px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [motion, canMove, play, stop]);

  const once = motion === "once" ? () => play(playFor) : undefined;

  return (
    // The source is swapped between a still and a GIF at runtime, which
    // next/image cannot express.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={img}
      src={a.src}
      alt=""
      aria-hidden="true"
      width={a.w}
      height={a.h}
      draggable={false}
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
      onPointerEnter={once}
      onPointerDown={once}
      onFocus={once}
      className={cn("select-none", className)}
      style={{ width, maxWidth: "100%", height: "auto" }}
    />
  );
}
