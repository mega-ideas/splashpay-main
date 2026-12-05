import { Info } from "@phosphor-icons/react/dist/ssr";
import { SubPage } from "@/components/shell/sub-page";
import { PillLink } from "@/components/glass/pill-button";
import { SETUP_STEP_COUNT, setupNav, type SetupSlug } from "@/lib/shops";

/** The honest banner on every owner set-up screen (design only, spec 5.7c). */
export function SetupBanner() {
  return (
    <p
      data-rise
      role="note"
      className="flex items-start gap-2 rounded-2xl px-3.5 py-2.5 text-[14px] font-semibold"
      style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}
    >
      <Info size={18} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>Coming soon: for now Splash adds shops for you</span>
    </p>
  );
}

/**
 * Chrome for the owner set-up walk-through: title, step, the banner, and
 * Back / Next links. Nothing here is a form: no screen collects or sends data.
 */
export function SetupFrame({ slug, nextLabel, children }: { slug: SetupSlug; nextLabel: string; children: React.ReactNode }) {
  const nav = setupNav(slug);
  return (
    <SubPage title={nav.title} back={nav.back}>
      {nav.step ? (
        <p data-rise className="-mt-2 px-1 text-[14px] text-sub">
          Step {nav.step} of {SETUP_STEP_COUNT}
        </p>
      ) : null}
      <SetupBanner />
      {children}
      <nav data-rise aria-label="Set-up steps" className="flex flex-col gap-2 pt-2">
        <PillLink href={nav.next} size="lg">
          {nextLabel}
        </PillLink>
        <PillLink href={nav.back} variant="secondary" size="lg">
          Back
        </PillLink>
      </nav>
    </SubPage>
  );
}

/** A labelled field that is shown but can't be used: the set-up screens are design only. */
export function PreviewField({ label, placeholder, hint }: { label: string; placeholder: string; hint?: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="px-1 text-[14px] font-semibold">{label}</span>
      <input
        disabled
        readOnly
        placeholder={placeholder}
        className="glass min-h-12 px-4 text-[16px] text-sub placeholder:text-faint disabled:cursor-not-allowed"
        style={{ borderRadius: 16 }}
      />
      {hint ? <span className="px-1 text-[13px] text-sub">{hint}</span> : null}
    </label>
  );
}
