"use client";

import Link from "next/link";
import { CaretRight } from "@/components/icons";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { Switch } from "@/components/me/switch";
import { cn } from "@/lib/cn";

// The Me screen's settings list: icon tile, label (and a quiet hint), a value
// on the right, then a chevron. A row is a link, a button, or (for anything
// not built yet) a plain row with a "Coming soon" chip and no chevron.

export interface RowProps {
  tone: OrbTone;
  icon: React.ReactNode;
  title: string;
  hint?: string;
  /** Quiet text or a chip on the right. */
  value?: React.ReactNode;
  href?: string;
  onClick?: () => void;
  first?: boolean;
}

export function Row({ tone, icon, title, hint, value, href, onClick, first }: RowProps) {
  const inner = (
    <>
      <Orb tone={tone} size="row">
        {icon}
      </Orb>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{title}</span>
        {hint ? <span className="block text-[13px] leading-snug text-sub">{hint}</span> : null}
      </span>
      {value !== undefined && value !== null ? <span className="flex shrink-0 items-center text-[14px] text-sub">{value}</span> : null}
      {href || onClick ? <CaretRight size={16} className="shrink-0 text-faint" aria-hidden="true" /> : null}
    </>
  );
  const cls = cn("flex min-h-[64px] w-full items-center gap-3 py-3 text-left", !first && "border-t border-line");
  if (href) {
    return (
      <Link href={href} className={cn("press", cls)}>
        {inner}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cn("press", cls)}>
        {inner}
      </button>
    );
  }
  return (
    <div className={cls} aria-disabled="true">
      {inner}
    </div>
  );
}

/**
 * A row whose control is a switch rather than a destination.
 *
 * Deliberately not a `value` on Row: Row wraps itself in a Link or a button
 * whenever it has somewhere to go, and a Switch is itself a button — nesting
 * them is invalid, and a tap would land on the wrapper instead of the switch.
 * So this shares Row's layout and divider and skips the wrapper entirely.
 */
export function SwitchRow({ tone, icon, title, hint, checked, onChange, first }: {
  tone: OrbTone;
  icon: React.ReactNode;
  title: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  first?: boolean;
}) {
  return (
    <div className={cn("flex min-h-[64px] w-full items-center gap-3 py-3 text-left", !first && "border-t border-line")}>
      <Orb tone={tone} size="row">
        {icon}
      </Orb>
      {/* min-w-0 so a long hint wraps instead of pushing the switch off a
          narrow screen - the switch is shrink-0 and must stay reachable. */}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{title}</span>
        {hint ? <span className="block text-[13px] leading-snug text-sub">{hint}</span> : null}
      </span>
      <Switch checked={checked} onChange={onChange} label={title} />
    </div>
  );
}

/** A quiet heading over a card of rows. */
export function ListTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="px-1 pt-1 text-[13px] font-semibold uppercase tracking-[0.06em] text-sub">
      {children}
    </h2>
  );
}

/** Small soft chip for a real status under the profile name. A link when it goes somewhere. */
export function StatusChip({ href, tone, icon, children }: { href?: string; tone: "green" | "gold"; icon: React.ReactNode; children: React.ReactNode }) {
  const style = tone === "green" ? { background: "var(--chip-green-bg)", color: "var(--green-text)" } : { background: "var(--chip-gold-bg)", color: "var(--gold-text)" };
  const chip = (
    <span className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold" style={style}>
      {icon}
      {children}
    </span>
  );
  return href ? (
    <Link href={href} className="press inline-flex min-h-11 items-center">
      {chip}
    </Link>
  ) : (
    <span className="inline-flex min-h-11 items-center">{chip}</span>
  );
}
