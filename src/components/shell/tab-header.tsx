import { ZekeButton } from "@/components/shell/zeke-button";

/**
 * Tab header (Grow, Card, Market): the title on the left; on the right an
 * optional actions slot, then the Ask Zeke button.
 */
export function TabHeader({ title, badge, actions }: { title: string; badge?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header data-rise className="flex h-[52px] items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2.5">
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
