import { chartGeometry, changePct, trendOf } from "@/lib/market";

/** Tiny 7-day line for a Market row. Shape only, coloured by its direction. */
export function Sparkline({ values, width = 64, height = 28 }: { values: number[]; width?: number; height?: number }) {
  const g = chartGeometry(values, width, height, 2);
  if (!g) return <span style={{ width, height }} className="block shrink-0" aria-hidden="true" />;
  const trend = trendOf(changePct(values));
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={trend === "up" ? "shrink-0 text-green" : trend === "down" ? "shrink-0 text-red" : "shrink-0 text-faint"}
      aria-hidden="true"
    >
      <path d={g.line} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
