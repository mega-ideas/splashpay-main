import Link from "next/link";
import { forwardRef } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost";
type Size = "md" | "lg";

const base =
  "press inline-flex items-center justify-center gap-2 rounded-[min(var(--radius-btn),999px)] font-semibold select-none disabled:opacity-45 disabled:pointer-events-none";
const sizes: Record<Size, string> = {
  md: "min-h-11 px-5 text-[15px]",
  lg: "min-h-14 px-6 text-[17px] w-full",
};
const variants: Record<Variant, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  ghost: "text-sub",
};

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size };

export const PillButton = forwardRef<HTMLButtonElement, ButtonProps>(function PillButton(
  { variant = "primary", size = "md", className, type = "button", ...rest },
  ref,
) {
  return <button ref={ref} type={type} className={cn(base, sizes[size], variants[variant], className)} {...rest} />;
});

export function PillLink({
  variant = "primary",
  size = "md",
  className,
  ...rest
}: React.ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={cn(base, sizes[size], variants[variant], className)} {...rest} />;
}
