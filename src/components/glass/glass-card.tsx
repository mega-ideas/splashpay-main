import { forwardRef } from "react";
import { cn } from "@/lib/cn";

type Props = React.HTMLAttributes<HTMLDivElement> & {
  strong?: boolean;
  /** Join the page's rise-in cascade (default on). */
  rise?: boolean;
};

/** Frosted panel over the aurora. Tokens only; fallbacks live in globals.css. */
export const GlassCard = forwardRef<HTMLDivElement, Props>(function GlassCard(
  { strong, rise = true, className, ...rest },
  ref,
) {
  return <div ref={ref} data-rise={rise ? "" : undefined} className={cn("glass", strong && "glass-strong", className)} {...rest} />;
});
