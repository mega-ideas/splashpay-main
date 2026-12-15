import { ActivityButton } from "@/components/shell/activity-button";
import { ZekeButton } from "@/components/shell/zeke-button";

/**
 * Tab header: an optional lead (a Back button when the tab was opened from a
 * flow), the title, then on the right an optional actions slot, Activity and
 * the Ask Zeke button.
 *
 * Activity and Zeke are the standing pair (15 Dec): the two things you reach
 * for from any screen, in the same place on every one of them. `actions` still
 * takes whatever that particular tab needs, and sits to their left.
 *
 * Pass `activity={false}` on a screen that IS the activity list, so it does
 * not offer a link to itself.
 */
export function TabHeader({
  title,
  titleControl,
  badge,
  actions,
  lead,
  activity = true,
}: {
  title: string;
  /**
   * Replaces the plain title with a control, for a tab whose title is also a
   * choice - Market, where the title says which market you are in and opens
   * the menu to change it (16 Dec 2026). Still only one h1 on the screen.
   */
  titleControl?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  lead?: React.ReactNode;
  activity?: boolean;
}) {
  return (
    <header data-rise className="flex h-[52px] items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2.5">
        {lead}
        {/* `display` is the one place the second face appears besides the
            balance. Spread over labels and body too it would stop being a
            voice and just become the font. */}
        {titleControl ?? <h1 className="display truncate text-[30px] leading-none tracking-[-0.03em]">{title}</h1>}
        {badge}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {actions}
        {activity ? <ActivityButton /> : null}
        <ZekeButton />
      </div>
    </header>
  );
}
