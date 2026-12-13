import { BottomNav } from "@/components/glass/bottom-nav";
import { SideRail } from "@/components/shell/side-rail";
import { featureOn } from "@/server/flags";

export default function TabsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Both navigations are always rendered; CSS shows the rail from
          1024px up and the bottom nav below it, so no screen can exist on
          one and not the other. */}
      <SideRail collect={featureOn("collect")} />
      <main className="with-rail pb-nav min-h-dvh px-4 pt-[calc(14px+env(safe-area-inset-top))]">{children}</main>
      <BottomNav collect={featureOn("collect")} />
    </>
  );
}
