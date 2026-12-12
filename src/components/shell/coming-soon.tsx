import { ArtHero } from "@/components/blueprint/blueprint-art";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import type { ArtName } from "@/lib/blueprint-assets";

/** Honest stub: anything not real says "Coming soon" (CLAUDE.md, spec 0). */
export function ComingSoon({
  tone,
  icon,
  art,
  title,
  body,
  children,
}: {
  tone: OrbTone;
  /** Shown when there is no `art`. */
  icon: React.ReactNode;
  /** An illustration in place of the icon tile, where one fits the stub. */
  art?: ArtName;
  title: string;
  body: string;
  children?: React.ReactNode;
}) {
  return (
    <GlassCard strong className="flex flex-col items-start gap-3 p-5">
      {art ? (
        <ArtHero name={art} />
      ) : (
        <Orb tone={tone} size="lg">
          {icon}
        </Orb>
      )}
      <span className="rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
        Coming soon
      </span>
      <h2 className="text-[22px] font-bold leading-tight tracking-tight">{title}</h2>
      <p className="text-[15px] text-sub">{body}</p>
      {children}
    </GlassCard>
  );
}
