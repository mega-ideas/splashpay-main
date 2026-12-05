"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/cn";

/**
 * A coin's round badge: the CoinGecko image (loaded from the API at runtime,
 * never bundled). The ticker shows only when there's no image or it fails to
 * load, so it never peeks through a logo's transparent parts. While the image
 * loads, the circle is an empty flat tint.
 */
export function CoinBadge({ symbol, image, size = 40, className }: { symbol: string; image: string | null; size?: number; className?: string }) {
  // Keyed by URL, so a badge reused for another coin starts fresh.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const showImage = Boolean(image) && failedSrc !== image;
  const loaded = loadedSrc === image;
  const text = symbol.slice(0, symbol.length > 4 ? 3 : 4).toUpperCase();
  return (
    <span
      className={cn("relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-bold text-ink", className)}
      style={{
        width: size,
        height: size,
        background: showImage && loaded ? "transparent" : "var(--chip-neutral-bg)",
        fontSize: Math.max(9, Math.round(size / (text.length > 3 ? 4.4 : 3.6))),
      }}
      aria-hidden="true"
    >
      {showImage ? (
        <Image
          src={image!}
          alt=""
          width={size}
          height={size}
          unoptimized
          className={cn("h-full w-full rounded-full object-contain transition-opacity duration-200 motion-reduce:transition-none", loaded ? "opacity-100" : "opacity-0")}
          onLoad={() => setLoadedSrc(image)}
          onError={() => setFailedSrc(image)}
        />
      ) : (
        text
      )}
    </span>
  );
}
