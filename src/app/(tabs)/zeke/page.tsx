import Link from "next/link";
import { ArrowLeft, Sparkle } from "@/components/icons";
import { Orb } from "@/components/glass/orb";
import { RiseIn } from "@/components/glass/rise";
import { ComingSoon } from "@/components/shell/coming-soon";
import { ZekeScreen, type ZekeMode } from "@/components/zeke/zeke-screen";
import { HowZekeWorks } from "@/components/zeke/zeke-sheets";
import { zekeCaps } from "@/server/zeke/config";
import { ZEKE_FIRST_SUGGESTION, parseZekeContext, safeZekeFrom } from "@/lib/zeke/context";

export const metadata = { title: "Zeke" };
// Flags and provider keys are read per request, never baked in at build time.
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const caps = zekeCaps();
  const q = await searchParams;
  // Back goes to the screen whose Zeke button opened this; its context picks the first suggestion.
  const back = safeZekeFrom(q.from);
  const context = parseZekeContext(q.context);
  const suggestion = context ? ZEKE_FIRST_SUGGESTION[context] : undefined;
  // Home's mic and paperclip: open the voice or upload sheet on arrival (when set up here).
  const rawMode = Array.isArray(q.mode) ? q.mode[0] : q.mode;
  const mode: ZekeMode | undefined = rawMode === "speak" || rawMode === "upload" ? rawMode : undefined;
  return (
    <RiseIn className="flex flex-col gap-4">
      <header data-rise className="flex items-center gap-3 pt-2">
        <Link href={back} aria-label="Back" className="glass press grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ borderRadius: 999 }}>
          <ArrowLeft size={20} />
        </Link>
        <Orb tone="violet" size="md">
          <Sparkle size={22} weight="fill" />
        </Orb>
        <span className="flex-1">
          <h1 className="text-[22px] font-bold leading-tight tracking-tight">Zeke</h1>
          <span className="block text-[13px] text-sub">Prepares payments. You approve.</span>
        </span>
        <HowZekeWorks chat={caps.enabled} />
      </header>
      {caps.enabled ? (
        // Deliberately not data-rise. The chat's composer is position: fixed
        // above the nav pill, and a [data-rise] ancestor carries a transform
        // while it rises - which makes a fixed descendant resolve against
        // that ancestor instead of the viewport. For those few hundred
        // milliseconds the composer sat ~65px lower, with the mic underneath
        // the nav, so a tap meant for the microphone opened Card instead.
        // The screen animates its own messages; it does not need this.
        <div>
          <ZekeScreen caps={{ voice: caps.voice, upload: caps.upload, capSen: caps.capSen }} suggestion={suggestion} mode={mode} />
        </div>
      ) : (
        <div data-rise>
          <ComingSoon tone="violet" icon={<Sparkle size={28} weight="bold" />} title="Zeke is off on this server" body="Zeke drafts payments from what you type, say or upload. You approve and sign every one yourself." />
        </div>
      )}
    </RiseIn>
  );
}
