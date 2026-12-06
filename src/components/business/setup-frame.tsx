import { Info } from "@phosphor-icons/react/dist/ssr";
import { SubPage } from "@/components/shell/sub-page";
import { PillLink } from "@/components/glass/pill-button";
import { SETUP_STEP_COUNT, setupNav, type SetupSlug } from "@/lib/shops";

/** The note on every owner set-up screen: an admin approves each shop before it takes payments. */
export function SetupBanner() {
  return (
    <p
      data-rise
      role="note"
      className="flex items-start gap-2 rounded-2xl px-3.5 py-2.5 text-[14px] font-semibold"
      style={{ background: "var(--chip-teal-bg)", color: "var(--teal-text)" }}
    >
      <Info size={18} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>A Splashz admin approves every shop before it takes payments</span>
    </p>
  );
}

/**
 * Chrome for the owner set-up steps: title, step, the note, and Back / Next.
 * `next` replaces the default Next link (e.g. a button that checks the step first).
 */
export function SetupFrame({
  slug,
  nextLabel,
  next,
  children,
}: {
  slug: SetupSlug;
  nextLabel: string;
  next?: React.ReactNode;
  children: React.ReactNode;
}) {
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
        {next ?? (
          <PillLink href={nav.next} size="lg">
            {nextLabel}
          </PillLink>
        )}
        <PillLink href={nav.back} variant="secondary" size="lg">
          Back
        </PillLink>
      </nav>
    </SubPage>
  );
}
