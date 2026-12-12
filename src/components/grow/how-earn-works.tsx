import Link from "next/link";
import { CaretRight } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { EARN_RISK, EARN_SHARIAH_LABEL } from "@/lib/yields";

/**
 * What actually happens when you put USDC into Earn, in the order it happens.
 *
 * Every sentence here is also true somewhere else in the app (the About Earn
 * sheet, the vault page, the risk footnote) - this screen is the one place
 * that puts them in order and has room to say why. No rate, no example
 * balance, no projection: see the route file for why.
 */

const STEPS = [
  {
    title: "You deposit, from your own wallet",
    body: "Your USDC moves straight from your wallet into Jupiter Lend's USDC vault. You get vault shares back, held in your name. Splashz is the screen you do it from, not a place the money stops.",
  },
  {
    title: "Borrowers pay interest on it",
    body: "People borrow against collateral and pay interest to do it. That interest is the rate. Nobody sets it by hand, so it moves every day - up when borrowing is busy, down when it is quiet.",
  },
  {
    title: "You withdraw whenever you want",
    body: "Your shares turn back into USDC in your wallet. There is no notice period and no lock-up. The one thing that can hold it up is the vault running short of cash, which is the next section.",
  },
] as const;

const RISKS = [
  {
    title: "The contract can fail",
    body: "Jupiter Lend is a smart-contract protocol. Contracts have bugs and have been exploited before, here and elsewhere. If that happens you can lose some or all of the money in the vault, and Splashz cannot get it back for you.",
  },
  {
    title: "A withdrawal can wait",
    body: "The vault lends your USDC out. If borrowers have taken more than it holds in cash, a withdrawal waits until enough is repaid. That is normal for lending, but it means withdraw any time is not the same as withdraw this second.",
  },
  {
    title: "The rate is not a promise",
    body: "It is variable, published by Jupiter Lend, and can fall to near nothing while your money sits there. Nothing on this screen is a forecast of what you will earn.",
  },
] as const;

export function HowEarnWorks() {
  return (
    <>
      <GlassCard className="px-4 py-4">
        <h2 className="text-[17px] font-semibold">Where your money goes</h2>
        <ol className="mt-4 flex flex-col gap-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-bold"
                style={{ background: "var(--chip-neutral-bg)" }}
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold">{s.title}</span>
                <span className="mt-1 block text-[14px] leading-relaxed text-sub">{s.body}</span>
              </span>
            </li>
          ))}
        </ol>
      </GlassCard>

      <GlassCard className="px-4 py-4">
        <h2 className="text-[17px] font-semibold">What you are taking on</h2>
        <ul className="mt-3 flex flex-col gap-4">
          {RISKS.map((r) => (
            <li key={r.title}>
              <span className="block text-[15px] font-semibold">{r.title}</span>
              <span className="mt-1 block text-[14px] leading-relaxed text-sub">{r.body}</span>
            </li>
          ))}
        </ul>
      </GlassCard>

      <GlassCard className="px-4 py-4">
        <h2 className="text-[17px] font-semibold">Shariah</h2>
        {/* The label is the finding, so it gets the full-strength colour the
            other cards give their titles; the reasoning under it is text-sub
            like every other body line on this screen. */}
        <p className="mt-2 text-[15px] font-semibold">{EARN_SHARIAH_LABEL}</p>
        <p className="mt-1 text-[14px] leading-relaxed text-sub">
          The return comes from interest paid by borrowers, which is what makes it conventional. No Shariah authority has ruled on
          it; this is our own reading, not a verdict. Splashz offers no Shariah-compliant Earn option today, and we would rather say
          so than leave it unsaid.
        </p>
      </GlassCard>

      <GlassCard className="px-4 py-4">
        <h2 className="text-[17px] font-semibold">Splashz never holds your money</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-sub">
          There is no Splashz account holding a balance for you. Every deposit and every withdrawal is a Solana transaction you sign
          yourself, from your own wallet, and you can see each one on-chain afterwards. If Splashz disappeared tomorrow your shares
          would still be yours, and Jupiter Lend would still let you withdraw them.
        </p>
      </GlassCard>

      <GlassCard className="px-4">
        <Link href="/grow" className="press flex min-h-14 items-center gap-3 py-2 text-left">
          <span className="flex-1 text-[15px] font-semibold">See today&apos;s rate</span>
          <CaretRight size={16} className="shrink-0 text-sub" aria-hidden="true" />
        </Link>
      </GlassCard>

      <p data-rise className="px-1 text-[12px] leading-relaxed text-sub">
        {EARN_RISK} Rate: Jupiter Lend. 30-day average: DeFiLlama. Not financial advice.
      </p>
    </>
  );
}
