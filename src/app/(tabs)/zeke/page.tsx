import { Sparkle } from "@phosphor-icons/react/dist/ssr";
import { RiseIn } from "@/components/glass/rise";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata = { title: "Zeke" };

export default function Page() {
  return (
    <RiseIn className="flex flex-col gap-4">
      <h1 data-rise className="pt-2 text-[28px] font-bold tracking-tight">Zeke</h1>
      <div data-rise>
        <ComingSoon tone="violet" icon={<Sparkle size={28} weight="bold" />} title="Zeke is coming soon" body="Ask Zeke to draft a payment. Zeke only drafts: you approve every payment yourself." />
      </div>
    </RiseIn>
  );
}
