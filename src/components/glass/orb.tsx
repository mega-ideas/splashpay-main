import { cn } from "@/lib/cn";

export type OrbTone = "gold" | "teal" | "blue" | "green" | "red" | "violet" | "pink" | "ink" | "accent" | "action";

const SIZES = { sm: 36, row: 40, md: 44, lg: 58, xl: 96 } as const;

/**
 * Flat icon tile with the icon in the tone colour. `sm`, `row` and `md` are rounded
 * squares (the tile radius); `lg` and `xl` are circles. Decorative unless
 * given a label.
 */
export function Orb({
  tone,
  size = "md",
  label,
  className,
  children,
}: {
  tone: OrbTone;
  size?: keyof typeof SIZES;
  label?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const px = SIZES[size];
  return (
    <span
      className={cn("orb", `orb-${tone}`, (size === "lg" || size === "xl") && "orb-round", "shrink-0", className)}
      style={{ width: px, height: px }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {children}
    </span>
  );
}
