import { Warning, WarningCircle } from "@phosphor-icons/react/dist/ssr";
import { GlassCard } from "@/components/glass/glass-card";
import { EARN_RISK_POINTS } from "@/lib/yields";
import { cn } from "@/lib/cn";

/** Small gold "Coming soon" (or "Soon") label. */
export function SoonChip({ label = "Coming soon", className }: { label?: string; className?: string }) {
  return (
    <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold", className)} style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
      {label}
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

/** Earn on devnet: rates are real, deposits are mainnet only. */
export function MainnetOnly({ reason }: { reason: string | null }) {
  return (
    <GlassCard className="flex items-start gap-3 p-4" style={{ background: "var(--chip-gold-bg)" }}>
      <WarningCircle size={22} weight="fill" className="mt-0.5 shrink-0 text-gold" />
      <p className="text-[14px]">
        <strong>Mainnet only.</strong> {reason ?? "Earn runs on mainnet only."} The rates shown are live from mainnet.
      </p>
    </GlassCard>
  );
}
