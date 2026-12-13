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
      <main className="with-rail pb-nav min-h-dvh px-4 pt-[calc(14px+env(safe-area-inset-top))]">
        {/* On a laptop the frame opens to 1180px, but the screens inside it
            are built for a phone. Without this the balance card stretched to
            a thousand pixels of empty blue and every tile grew with it: the
            phone layout, zoomed, not a desktop one. The column keeps its own
            width and centres in the space the rail leaves. */}
        <div className="tab-column">{children}</div>
      </main>
      <BottomNav collect={featureOn("collect")} />
    </>
  );
}
