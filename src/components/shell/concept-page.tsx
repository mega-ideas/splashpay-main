import { notFound } from "next/navigation";
import { Sparkle } from "@/components/icons";
import { ComingSoon } from "@/components/shell/coming-soon";
import { SubPage } from "@/components/shell/sub-page";
import { concept, type ConceptId } from "@/lib/concepts";
import { featureOn } from "@/server/flags";

/**
 * The one screen every design-only route renders.
 *
 * Two rules are enforced here rather than in each route file, so neither can
 * be forgotten when the next concept is added:
 *
 *   - off means gone. A concept whose flag is off 404s; it does not render a
 *     teaser, a greyed-out form or a disabled button. CLAUDE.md: "off means
 *     no tile, tab or route, not a 'Coming soon' screen."
 *   - on means honest. What renders is the existing ComingSoon stub, so the
 *     "Coming soon" chip and the "not built yet" sentence are the only thing
 *     on the page. No sample balance, no fake rate, nothing to tap that looks
 *     like it would move money.
 */
export function ConceptPage({ id }: { id: ConceptId }) {
  // Through the helper, not the literal map: `as const satisfies` keeps each
  // entry's exact shape, so an entry with no `note` would have no such key.
  const c = concept(id);
  if (!featureOn(c.flag)) notFound();
  return (
    <SubPage title={c.title} back={c.back}>
      {/* No wrapper here: SubPage's RiseIn animates its DIRECT [data-rise]
          children, and ComingSoon's card already is one. Wrapping it nests a
          rise target inside another, and the inner one never animates - it
          just sits at opacity 0, so the screen renders empty. */}
      <ComingSoon
        tone={c.tone}
        art={c.art}
        icon={<Sparkle size={28} weight="fill" />}
        title={c.heading}
        body={c.body}
      />
      {c.note ? (
        <p data-rise className="px-1 text-[12px] leading-relaxed text-sub">
          {c.note}
        </p>
      ) : null}
    </SubPage>
  );
}
