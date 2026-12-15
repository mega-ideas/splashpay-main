import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { QrCode, UsersThree } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillLink } from "@/components/glass/pill-button";
import { SubPage } from "@/components/shell/sub-page";
import { MAX_SPLIT_WAYS, MIN_SPLIT_WAYS } from "@/lib/orders/split";
import { featureOn } from "@/server/flags";

export const metadata: Metadata = { title: "Split the table" };

/**
 * Where splitting lives, for anyone who comes looking from More (D53).
 *
 * A split starts from a table's own bill, not from here: there is nothing to
 * divide until a café has priced something. So this screen says where to go
 * and what will happen, and does not pretend to be a calculator - the shares
 * are made by the shop's menu, on the table's screen, and each one is a real
 * order with its own code.
 */
export default function Page() {
  if (!featureOn("split")) notFound();
  return (
    <SubPage title="Split the table" back="/more">
      <div className="flex flex-col gap-4">
        <GlassCard strong className="flex items-center gap-4 p-5">
          <Orb tone="pink" size="xl">
            <UsersThree size={38} weight="fill" />
          </Orb>
          <div className="min-w-0">
            <h1 className="text-[22px] font-bold leading-tight tracking-tight">Everyone pays their own share</h1>
            <p className="mt-1 text-[14px] text-sub">
              Between {MIN_SPLIT_WAYS} and {MAX_SPLIT_WAYS} people, straight from their own wallets.
            </p>
          </div>
        </GlassCard>

        <GlassCard className="flex flex-col gap-3 p-5">
          <p className="text-[15px] font-semibold">How it works</p>
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-[14px] text-sub marker:font-bold marker:text-ink">
            <li>Scan the table&apos;s QR and add what the table is having.</li>
            <li>At the review, choose how many people are splitting it.</li>
            <li>Each share gets its own code. Pass the phone round, or let everyone scan theirs.</li>
            <li>The café sees each share land, and the table is settled when the last one is paid.</li>
          </ol>
          <p className="text-[13px] text-sub">
            The shares always add up to the bill exactly. A share nobody pays simply expires; the ones already paid stay
            paid. Splashz never holds your money.
          </p>
        </GlassCard>

        <PillLink href="/scan" size="lg">
          <QrCode size={20} weight="bold" aria-hidden="true" />
          Scan a table QR
        </PillLink>
      </div>
    </SubPage>
  );
}
