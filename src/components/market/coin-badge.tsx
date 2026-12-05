"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/cn";

/**
 * A coin's round badge: its ticker on a flat tint, covered by the CoinGecko
 * image once that loads (images come from the API at runtime, never bundled).
 * If the image fails, the ticker stays.
 */
export function CoinBadge({ symbol, image, size = 40, className }: { symbol: string; image: string | null; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const text = symbol.slice(0, symbol.length > 4 ? 3 : 4).toUpperCase();
  return (
    <span
      className={cn("relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-bold text-ink", className)}
      style={{ width: size, height: size, background: "var(--chip-neutral-bg)", fontSize: Math.max(9, Math.round(size / (text.length > 3 ? 4.4 : 3.6))) }}
      aria-hidden="true"
    >
      {text}
      {image && !failed ? (
        <Image
          src={image}
          alt=""
          width={size}
          height={size}
          unoptimized
          className="absolute inset-0 h-full w-full rounded-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : null}
    </span>
  );
}
