import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { RiseIn } from "@/components/glass/rise";
import { ZekeButton } from "@/components/shell/zeke-button";

/**
 * Screen chrome for pushed pages: back button, title, rise-in content, and
 * the Ask Zeke button at the top right (D47: every screen header). Zeke's own
 * pages pass `zeke={false}` so it never links to itself.
 */
export function SubPage({
  title,
  back = "/",
  children,
  action,
  zeke = true,
}: {
  title: string;
  back?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  zeke?: boolean;
}) {
  return (
    <main className="min-h-dvh px-4 pb-12 pt-[calc(14px+env(safe-area-inset-top))]">
      <RiseIn className="flex flex-col gap-4">
        <header data-rise className="flex items-center gap-3">
          <Link href={back} aria-label="Back" className="glass press grid h-12 w-12 shrink-0 place-items-center rounded-full" style={{ borderRadius: 999 }}>
            <ArrowLeft size={22} />
          </Link>
          <h1 className="min-w-0 flex-1 truncate text-[22px] font-bold tracking-tight">{title}</h1>
          {action}
          {zeke ? <ZekeButton /> : null}
        </header>
        {children}
      </RiseIn>
    </main>
  );
}
