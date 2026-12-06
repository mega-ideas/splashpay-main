"use client";

import { useMemo } from "react";
import QRCode from "qrcode";
import { cn } from "@/lib/cn";

/**
 * A QR code drawn as one SVG path in `currentColor`. It always sits on a
 * light tile with a quiet zone (white and black, in both themes), because
 * many scanners can't read light-on-dark codes.
 */
export function QrSvg({ value, label, className }: { value: string; label: string; className?: string }) {
  const { size, path } = useMemo(() => {
    const m = QRCode.create(value, { errorCorrectionLevel: "M" }).modules;
    let d = "";
    for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) if (m.get(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return { size: m.size, path: d };
  }, [value]);
  return (
    <div className={cn("rounded-3xl bg-white p-4 text-black", className)}>
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="block h-auto w-full" shapeRendering="crispEdges">
        <path d={path} fill="currentColor" />
      </svg>
    </div>
  );
}
