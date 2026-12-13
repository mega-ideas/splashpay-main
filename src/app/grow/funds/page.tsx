import { ArrowSquareOut, Bank, Info, Lock, Prohibit, Scales } from "@/components/icons";
import { SubPage } from "@/components/shell/sub-page";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { SoonChip, TagChip } from "@/components/grow/bits";
import { TOKENIZED_FUNDS, accessLine, withinReach, type TokenizedFund } from "@/lib/funds";
import { EARN_SHARIAH_LABEL, asOfText, rateDisplay, type VaultYield } from "@/lib/yields";
import { getVaultYields } from "@/server/yields";
import { featureOn } from "@/server/flags";

export const metadata = { title: "Funds" };

/**
 * Funds (14 Dec 2026). The ask was to make Shariah and tokenized bond funds
 * exist in Earn. One of the two does exist, and this screen draws the line
 * between them in public rather than papering over it.
 *
 * Nothing here can be bought in Splashz. Every row leaves to the issuer, and
 * the screen says so before the list rather than after it.
 */

function Rate({ y }: { y: VaultYield | undefined }) {
  const r = rateDisplay(y?.apy30dBps ?? null, y?.apyBps ?? null);
  const none = !y || (y.apy30dBps === null && y.apyBps === null);
  return (
    <span className="shrink-0 text-right">
      <span className={none ? "tabular block text-[14px] font-semibold text-sub" : "tabular block text-[17px] font-bold"}>{r.big}</span>
      <span className="block text-[11px] text-sub">{none ? "no rate from DeFiLlama" : r.small}</span>
    </span>
  );
}

function FundRow({ fund, yld }: { fund: TokenizedFund; yld: VaultYield | undefined }) {
  const reachable = withinReach(fund);
  return (
    <a
      href={fund.url}
      target="_blank"
      rel="noreferrer"
      className="flex min-h-16 items-start gap-3 py-3.5 first:pt-3 last:pb-3"
      aria-label={`${fund.symbol}, ${fund.name}, on ${fund.manager}'s own site`}
    >
      <Orb tone={reachable ? "green" : "blue"} size="md">
        {reachable ? <Bank size={20} weight="fill" /> : <Lock size={20} weight="fill" />}
      </Orb>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[15.5px] font-bold">{fund.symbol}</span>
          {reachable ? <TagChip tone="green">No minimum</TagChip> : null}
        </span>
        <span className="mt-0.5 block text-[12.5px] text-sub">
          {fund.name} · {fund.manager}
        </span>
        <span className="mt-1 block text-[12px] text-sub">{accessLine(fund)}</span>
      </span>
      <Rate y={yld} />
      <ArrowSquareOut size={15} className="mt-1 shrink-0 text-sub" aria-hidden="true" />
    </a>
  );
}

export default async function Page() {
  const { rates, stale, asOf } = await getVaultYields();
  const reachable = TOKENIZED_FUNDS.filter(withinReach).length;

  return (
    <SubPage title="Funds" back="/grow">
      <div data-rise>
        <GlassCard className="flex items-start gap-3 p-4">
          <Orb tone="blue" size="md">
            <Bank size={20} weight="fill" />
          </Orb>
          <p className="text-[14px] leading-relaxed">
            Funds that hold real bonds and have a token on Solana. <strong className="font-bold">Splashz can&apos;t buy these</strong> — it isn&apos;t a dealer in
            securities, so every one opens the issuer&apos;s own site, where they decide who may invest.
          </p>
        </GlassCard>
      </div>

      <section aria-labelledby="bond-funds">
        <h2 id="bond-funds" className="px-1 pb-2 pt-1 text-[13px] font-bold uppercase tracking-wide text-sub">
          Tokenized bond funds
        </h2>
        <GlassCard className="px-4 py-1">
          <div className="divide-y divide-line">
            {TOKENIZED_FUNDS.map((f) => (
              <FundRow key={f.id} fund={f} yld={rates[f.pool]} />
            ))}
          </div>
        </GlassCard>
        <p className="px-1 pt-2 text-[12px] leading-relaxed text-sub">
          {reachable === 1 ? "One of these four is open to ordinary investors" : `${reachable} of these four are open to ordinary investors`}. The rest sell only
          to qualified purchasers — a bar measured in millions — so they are here to show what exists, not as something to aim at.
        </p>
      </section>

      <section aria-labelledby="shariah-funds">
        <h2 id="shariah-funds" className="px-1 pb-2 pt-1 text-[13px] font-bold uppercase tracking-wide text-sub">
          Shariah funds
        </h2>
        <GlassCard className="flex items-start gap-3 p-4">
          <Orb tone="gold" size="md">
            <Prohibit size={20} weight="fill" />
          </Orb>
          <span className="flex-1">
            <span className="block text-[15.5px] font-bold">There isn&apos;t one on Solana yet</span>
            <span className="mt-1 block text-[13px] leading-relaxed text-sub">
              We searched every pool DeFiLlama tracks on Solana for sukuk, Islamic, Shariah and halal funds on 14 Dec 2026 and found none. Rather than dress up
              something else as one, we&apos;d sooner say so.
            </span>
          </span>
        </GlassCard>

        {featureOn("funds") ? (
          <GlassCard className="mt-2 flex items-start gap-3 p-4" aria-disabled="true">
            <Orb tone="teal" size="md">
              <Scales size={20} weight="fill" />
            </Orb>
            <span className="flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[15.5px] font-bold">Ours, when they open</span>
                <SoonChip label="Soon" />
              </span>
              <span className="mt-1 block text-[13px] leading-relaxed text-sub">
                Bitcoin, US dollar and ringgit funds from a licensed fund manager. Not open, nothing can be bought, and each will show its fund manager, Shariah
                adviser, fees and risks first.
              </span>
            </span>
          </GlassCard>
        ) : null}
      </section>

      <GlassCard className="flex items-start gap-3 p-4">
        <Info size={20} weight="fill" className="mt-0.5 shrink-0 text-teal" aria-hidden="true" />
        <p className="text-[14px] leading-relaxed">
          Every fund above pays coupon interest on government debt. {EARN_SHARIAH_LABEL}, and the same goes for Earn on Jupiter Lend.
        </p>
      </GlassCard>

      <p data-rise className="px-1 text-[12px] leading-relaxed text-sub">
        Rates are variable and come from DeFiLlama{asOfText(asOf)}
        {stale ? ", last good reading" : ""}. Access rules, minimums and what each fund holds are the issuer&apos;s own, read from their sites on 14 Dec 2026 —
        check them there before you act. These are securities, and their value can fall. Splashz never holds your money.
      </p>
    </SubPage>
  );
}
