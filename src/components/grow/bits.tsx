import { Lightning, ShieldCheck, Warning } from "@phosphor-icons/react/dist/ssr";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { EARN_RISK_POINTS, EARN_TRUST, PAY_FROM_EARN } from "@/lib/yields";
import { cn } from "@/lib/cn";

/** Small gold "Coming soon" (or "Soon") label. */
export function SoonChip({ label = "Coming soon", className }: { label?: string; className?: string }) {
  return (
    <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold", className)} style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
      {label}
    </span>
  );
}

/**
 * Grow hero chip (spec 7a): 12px, weight 600, radius 12. Neutral on the
 * strong well, "ok" in green on 16% green, "warn" in gold on a soft amber.
 */
export function Chip({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "ok" | "warn" }) {
  const style =
    tone === "ok"
      ? { background: "color-mix(in srgb, var(--green-text) 16%, transparent)", color: "var(--green-text)" }
      : tone === "warn"
        ? { background: "rgba(245, 165, 36, 0.14)", color: "var(--gold-text)" }
        : { background: "var(--well-strong)", color: "var(--text)" };
  return (
    <span className="rounded-[12px] px-2.5 py-[5px] text-[12px] font-semibold" style={style}>
      {children}
    </span>
  );
}

/** Quiet neutral label, e.g. a risk tier. */
export function TagChip({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "green" | "gold" | "red" }) {
  const bg = { neutral: "var(--chip-neutral-bg)", green: "var(--chip-green-bg)", gold: "var(--chip-gold-bg)", red: "var(--chip-red-bg)" }[tone];
  const color = { neutral: "var(--text)", green: "var(--green-text)", gold: "var(--gold-text)", red: "var(--red-text)" }[tone];
  return (
    <span className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: bg, color }}>
      {children}
    </span>
  );
}

/** The Earn risk lines as a card (spec 5.5: on every Earn screen). */
export function RiskCard({ title = "Risks" }: { title?: string }) {
  return (
    <GlassCard className="p-4">
      <h2 className="text-[16px] font-bold">{title}</h2>
      <ul className="mt-2 flex flex-col gap-2">
        {EARN_RISK_POINTS.map((r) => (
          <li key={r} className="flex items-start gap-2.5 text-[14px]">
            <Warning size={18} weight="bold" className="mt-0.5 shrink-0 text-gold" aria-hidden="true" />
            <span>{r}</span>
          </li>
        ))}
      </ul>
    </GlassCard>
  );
}

/**
 * Earn on devnet: rates are real, deposits are mainnet only. A small chip in
 * the style of Home's network chip; the reason sits under the buttons.
 */
export function MainnetChip() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: "currentColor" }} aria-hidden="true" />
      Mainnet only · live rates
    </span>
  );
}

/** "In your own wallet · you sign every move · withdraw any time". */
export function TrustLine({ className }: { className?: string }) {
  return (
    <p data-rise className={cn("-mt-1 flex items-center gap-1.5 px-1 text-[12px] text-sub", className)}>
      <ShieldCheck size={16} weight="fill" className="shrink-0 text-gold" aria-hidden="true" />
      {EARN_TRUST}
    </p>
  );
}

/** "Pay from Earn" isn't built: the same card and copy on every screen. */
export function PayFromEarnCard() {
  return (
    <GlassCard data-rise className="flex items-center gap-3 p-4" aria-disabled="true">
      <Orb tone="gold" size="md">
        <Lightning size={20} weight="fill" />
      </Orb>
      <div className="flex-1">
        <p className="text-[16px] font-bold">{PAY_FROM_EARN.title}</p>
        <p className="text-[13px] text-sub">{PAY_FROM_EARN.body}</p>
      </div>
      <SoonChip />
    </GlassCard>
  );
}
