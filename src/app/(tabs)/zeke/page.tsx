import Link from "next/link";
import { GearSix, Sparkle } from "@phosphor-icons/react/dist/ssr";
import { Orb } from "@/components/glass/orb";
import { RiseIn } from "@/components/glass/rise";
import { ComingSoon } from "@/components/shell/coming-soon";
import { ZekeScreen } from "@/components/zeke/zeke-screen";
import { zekeCaps } from "@/server/zeke/config";

export const metadata = { title: "Zeke" };
// Flags and provider keys are read per request, never baked in at build time.
export const dynamic = "force-dynamic";

export default function Page() {
  const caps = zekeCaps();
  return (
    <RiseIn className="flex flex-col gap-4">
      <header data-rise className="flex items-center gap-3 pt-2">
        <Orb tone="violet" size="md">
          <Sparkle size={22} weight="fill" />
        </Orb>
        <span className="flex-1">
          <h1 className="text-[22px] font-bold leading-tight tracking-tight">Zeke</h1>
          <span className="block text-[13px] text-sub">Prepares payments. You approve.</span>
        </span>
        <Link href="/zeke/allowance" aria-label="Zeke's allowance" className="glass press grid h-12 w-12 place-items-center rounded-full" style={{ borderRadius: 999 }}>
          <GearSix size={22} />
        </Link>
      </header>
      {caps.enabled ? (
        <div data-rise>
          <ZekeScreen caps={{ voice: caps.voice, upload: caps.upload, capSen: caps.capSen }} />
        </div>
      ) : (
        <div data-rise>
          <ComingSoon tone="violet" icon={<Sparkle size={28} weight="bold" />} title="Zeke is off on this server" body="Zeke drafts payments from what you type, say or upload. You approve and sign every one yourself." />
        </div>
      )}
    </RiseIn>
  );
}
