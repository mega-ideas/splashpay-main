import { notFound } from "next/navigation";
import { CalendarBlank, Prohibit, ShieldCheck, Sparkle, UsersThree } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { SubPage } from "@/components/shell/sub-page";
import { ComingSoon } from "@/components/shell/coming-soon";
import { zekeAllowanceOn } from "@/server/flags";

export const metadata = { title: "Zeke's allowance" };

// Design only (D41, ZEKE_ALLOWANCE_ENABLED=false): nothing here is saved or
// enforced. Today every Zeke draft still needs your approval and signature.
const ROWS = [
  { Icon: ShieldCheck, title: "RM 100 a day", body: "The most Zeke could spend for you in one day." },
  { Icon: UsersThree, title: "Saved people and verified shops", body: "Nobody new, and never an address from a photo." },
  { Icon: CalendarBlank, title: "Lasts 30 days", body: "Then it ends on its own." },
  { Icon: Prohibit, title: "Revoke any time", body: "One tap, and Zeke is back to drafts only." },
];

export default function Page() {
  // Round 1: a 404 until ZEKE_ALLOWANCE_ENABLED; Zeke only drafts today.
  if (!zekeAllowanceOn()) notFound();
  return (
    <SubPage title="Zeke's allowance" back="/zeke" zeke={false}>
      <div data-rise>
        <ComingSoon
          tone="violet"
          icon={<Sparkle size={28} weight="bold" />}
          title="Zeke's allowance is coming soon"
          body="A small daily limit Zeke could pay within without asking each time. It will be enforced by your wallet, not by the chat. Until then, Zeke only drafts and you approve every payment."
        />
      </div>
      <GlassCard className="p-4" aria-label="Design preview">
        <p className="text-[13px] font-bold text-sub">Design preview · nothing is saved</p>
        <ul className="mt-2 flex flex-col">
          {ROWS.map(({ Icon, title, body }, i) => (
            <li key={title} className={`flex items-start gap-3 py-3 ${i ? "border-t border-line" : ""}`}>
              <Orb tone="violet" size="sm">
                <Icon size={18} weight="fill" />
              </Orb>
              <span>
                <span className="block text-[15px] font-semibold">{title}</span>
                <span className="block text-[13px] text-sub">{body}</span>
              </span>
            </li>
          ))}
        </ul>
        <button type="button" disabled className="btn-primary mt-2 min-h-14 w-full rounded-full text-[17px] font-semibold opacity-45">
          Turn on allowance · coming soon
        </button>
      </GlassCard>
    </SubPage>
  );
}
