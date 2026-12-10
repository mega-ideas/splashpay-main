import { BottomNav } from "@/components/glass/bottom-nav";
import { featureOn } from "@/server/flags";

export default function TabsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <main className="pb-nav min-h-dvh px-4 pt-[calc(14px+env(safe-area-inset-top))]">{children}</main>
      <BottomNav collect={featureOn("collect")} />
    </>
  );
}
