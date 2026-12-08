import { ZekeButton } from "@/components/shell/zeke-button";

/**
 * Tab header: an optional lead (a Back button when the tab was opened from a
 * flow), the title, then on the right an optional actions slot and the Ask
 * Zeke button.
 */
export function TabHeader({ title, badge, actions, lead }: { title: string; badge?: React.ReactNode; actions?: React.ReactNode; lead?: React.ReactNode }) {
  return (
    <header data-rise className="flex h-[52px] items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2.5">
        {lead}
        <h1 className="truncate text-[30px] font-semibold leading-none tracking-[-0.03em]">{title}</h1>
        {badge}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {actions}
        <ZekeButton />
      </div>
    </header>
  );
}
