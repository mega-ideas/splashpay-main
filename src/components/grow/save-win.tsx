"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CaretRight, Gift, Info, Warning } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Sheet } from "@/components/glass/sheet";
import {
  PROGRAMS,
  chanceBps,
  modelCycle,
  programById,
  saverShareCents,
  type Cycle,

  type ProgramId,
} from "@/lib/save-win";

/**
 * Save & Win: a modelled prize-linked savings programme.
 *
 * Everything on this screen is a model. No vault is deployed, no balance is
 * real, nothing can be contributed and nothing is paid out. The strategy paper
 * (13 Dec 2026, p26) sets the gate: until the legal classification is settled
 * we may show "a clearly labeled no-money prototype only" - so the banner at
 * the top says exactly that and never scrolls out of the story.
 *
 * The numbers come from src/lib/save-win.ts, which is the paper's arithmetic
 * with unit tests against its published figures. The screen leads with the
 * saver's ordinary yield, not the prize: the paper asks for "transparent
 * progress, not a prize-first UI" (p25), and a prize-first screen is also how
 * a savings product starts to look like a lottery.
 */

/** The paper models a constant 7% underlying APY. It is an assumption, not a rate on offer. */
const APY_BPS = 700;

/** The paper's own TVL rows, so the screen never shows a figure it has not published. */
const POOLS = [
  { cents: 300_000_00, label: "$300k" },
  { cents: 1_000_000_00, label: "$1m" },
  { cents: 5_000_000_00, label: "$5m" },
];

/** Savers assumed in the pool, for the odds. The paper's worked example uses 1,000. */
const SAVERS = 1_000;

const usd = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

const pct = (bps: number) => `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 1)}%`;

export function SaveWin() {
  const [programId, setProgramId] = useState<ProgramId>("weekly");
  const [poolCents, setPoolCents] = useState(POOLS[0]!.cents);
  const [terms, setTerms] = useState(false);
  const program = programById(programId);
  const cycle = modelCycle(program, poolCents, APY_BPS);

  return (
    <div className="flex flex-col gap-4">
      <Prototype />

      <ProgramPicker value={programId} onChange={setProgramId} />

      <PoolPicker value={poolCents} onChange={setPoolCents} />

      <YourSide cycle={cycle} />

      <WhereItGoes cycle={cycle} />

      <ThisCycle cycle={cycle} />

      <NeverWin cycle={cycle} />

      <HowCounted />

      <BeforeLaunch onTerms={() => setTerms(true)} />

      <Sheet open={terms} onClose={() => setTerms(false)} title="Terms and eligibility">
        <div className="flex flex-col gap-3 text-[14px] leading-[1.5] text-sub">
          <p className="text-[15px] font-semibold text-[color:var(--text)]">There is nothing to join yet.</p>
          <p>
            Save &amp; Win is a design. No contract is deployed, no money can be contributed and nothing is paid out. These screens
            exist so the rules can be read and argued with before anything is built.
          </p>
          <p>
            If it launches, savers would contribute USDC to a pooled lending strategy. {pct(6000)} of positive realised net yield
            would be shared with every saver in proportion to their time-weighted balance, {pct(3000)} would fund additional
            rewards for a few savers chosen by a published rule, {pct(500)} would be a protocol fee and {pct(500)} would go to a
            ring-fenced reserve.
          </p>
          <p>
            Deposited principal is never redistributed as a prize, there are no paid tickets, and no borrowing or leverage is
            used. That does not make principal or yield guaranteed: a lending strategy can lose money, a stablecoin can lose its
            peg and a contract can fail.
          </p>
          <p>
            Splashz is a non-custodial interface: it doesn&apos;t lend, set rates or hold your assets. The underlying strategy is
            interest-based, and not Shariah-compliant in our assessment.
          </p>
          <p>
            Rates are variable. The figures on this screen are modelled from an assumed 7% a year, constant over the cycle, with
            no costs or losses. Source: Splashz product strategy, 13 December 2026.
          </p>
        </div>
      </Sheet>
    </div>
  );
}

/** The label the paper requires, at the top, before any number. */
function Prototype() {
  return (
    <GlassCard className="flex items-start gap-3 p-4" strong>
      <span className="mt-px shrink-0" style={{ color: "var(--gold-text)" }} aria-hidden="true">
        <Warning size={20} weight="fill" />
      </span>
      <p className="text-[13.5px] leading-[1.45]">
        <span className="font-bold">Concept with sample data. Save &amp; Win isn&apos;t available.</span>{" "}
        <span className="text-sub">
          Nothing here holds money. The figures model what the programme would pay; they are not a balance and not an offer.
        </span>
      </p>
    </GlassCard>
  );
}

function ProgramPicker({ value, onChange }: { value: ProgramId; onChange: (v: ProgramId) => void }) {
  return (
    <section aria-labelledby="sw-program" className="flex flex-col gap-2.5">
      <h2 id="sw-program" className="text-[17px] font-bold tracking-[-0.02em]">
        Which programme
      </h2>
      <div role="radiogroup" aria-labelledby="sw-program" className="grid grid-cols-3 gap-2">
        {PROGRAMS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={value === p.id}
            onClick={() => onChange(p.id)}
            className="press flex min-h-[76px] flex-col items-start justify-center gap-0.5 rounded-2xl px-3 py-2.5 text-left"
            style={{
              background: value === p.id ? "var(--accent-soft)" : "var(--surface)",
              boxShadow: "var(--shadow)",
              outline: value === p.id ? "2px solid var(--accent)" : "none",
              outlineOffset: -2,
            }}
          >
            <span className="text-[14.5px] font-bold">{p.label}</span>
            <span className="text-[12px] text-sub">{usd(p.minCents)} min</span>
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: p.status === "pilot" ? "var(--green-text)" : "var(--text-faint)" }}>
              {p.status === "pilot" ? "Pilot first" : "Later"}
            </span>
          </button>
        ))}
      </div>
      <p className="text-[12.5px] leading-[1.4] text-sub">
        Weekly would pilot first, then monthly, then daily. Minimums are proposals, not final.
      </p>
    </section>
  );
}

function PoolPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <section aria-labelledby="sw-pool" className="flex flex-col gap-2.5">
      <h2 id="sw-pool" className="text-[17px] font-bold tracking-[-0.02em]">
        If the pool held
      </h2>
      <div role="radiogroup" aria-labelledby="sw-pool" className="flex gap-2">
        {POOLS.map((p) => (
          <button
            key={p.cents}
            type="button"
            role="radio"
            aria-checked={value === p.cents}
            onClick={() => onChange(p.cents)}
            className="press min-h-11 flex-1 rounded-full px-3 text-[14px] font-bold"
            style={{
              background: value === p.cents ? "var(--accent)" : "var(--surface)",
              color: value === p.cents ? "#ffffff" : "var(--text)",
              boxShadow: "var(--shadow)",
            }}
          >
            {p.label}
          </button>
        ))}
      </div>
    </section>
  );
}

/** The saver's own number first: what an ordinary deposit earns, prize or no prize. */
function YourSide({ cycle }: { cycle: Cycle }) {
  const reduce = useReducedMotion();
  const deposit = cycle.program.minCents;
  const mine = saverShareCents(deposit, cycle.tvlCents, cycle.split.saversCents);
  return (
    <GlassCard className="flex flex-col gap-1 p-4" strong>
      <p className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-faint">
        A {usd(deposit)} deposit, held all {cycle.program.days === 1 ? "day" : cycle.program.days === 7 ? "week" : "month"}
      </p>
      <motion.p
        key={`${cycle.program.id}-${cycle.tvlCents}`}
        initial={reduce ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: "easeOut" }}
        className="text-[38px] font-extrabold leading-none tracking-[-0.035em]"
      >
        {usd(mine)}
      </motion.p>
      <p className="text-[13px] leading-[1.4] text-sub">
        Your ordinary share of the yield, paid whether or not you are picked for a reward. Winning carries no penalty: a winner
        gets this too.
      </p>
    </GlassCard>
  );
}

const SLICES = [
  { key: "savers", label: "Every saver", bps: 6000, tone: "var(--accent)" },
  { key: "rewards", label: "Rewards", bps: 3000, tone: "var(--gold-text)" },
  { key: "protocol", label: "Protocol", bps: 500, tone: "var(--violet-text)" },
  { key: "reserve", label: "Reserve", bps: 500, tone: "var(--teal-text)" },
] as const;

function WhereItGoes({ cycle }: { cycle: Cycle }) {
  const reduce = useReducedMotion();
  const amounts: Record<string, number> = {
    savers: cycle.split.saversCents,
    rewards: cycle.split.rewardsCents,
    protocol: cycle.split.protocolCents,
    reserve: cycle.split.reserveCents,
  };
  return (
    <section aria-labelledby="sw-split" className="flex flex-col gap-2.5">
      <h2 id="sw-split" className="text-[17px] font-bold tracking-[-0.02em]">
        Where the yield goes
      </h2>
      <GlassCard className="flex flex-col gap-3 p-4">
        <p className="text-[13px] text-sub">
          The pool would earn about <span className="font-bold text-[color:var(--text)]">{usd(cycle.grossCents)}</span> this
          cycle at an assumed 7% a year, variable. It divides like this.
        </p>
        {/* One bar, four slices: the shape of the rule is the point, not four separate charts. */}
        <div className="flex h-3 overflow-hidden rounded-full" style={{ background: "var(--well-strong)" }} aria-hidden="true">
          {SLICES.map((s, i) => (
            <motion.span
              key={s.key}
              initial={reduce ? false : { width: 0 }}
              animate={{ width: `${s.bps / 100}%` }}
              transition={{ duration: 0.5, delay: reduce ? 0 : i * 0.07, ease: "easeOut" }}
              style={{ background: s.tone, display: "block" }}
            />
          ))}
        </div>
        <ul className="flex flex-col gap-2">
          {SLICES.map((s) => (
            <li key={s.key} className="flex min-h-7 items-center gap-2.5">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.tone }} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{s.label}</span>
              <span className="text-[13px] text-sub">{pct(s.bps)}</span>
              <span className="w-[86px] text-right text-[14px] font-bold tabular-nums">{usd(amounts[s.key]!)}</span>
            </li>
          ))}
        </ul>
        <p className="text-[12px] leading-[1.4] text-faint">
          Nothing is distributed and no fee is taken in a cycle that earned nothing. Rounding leftovers go to the reserve, which
          is a buffer, not insurance. Principal is never moved into rewards.
        </p>
      </GlassCard>
    </section>
  );
}

function ThisCycle({ cycle }: { cycle: Cycle }) {
  const { tier, awards } = cycle;
  return (
    <section aria-labelledby="sw-rewards" className="flex flex-col gap-2.5">
      <h2 id="sw-rewards" className="text-[17px] font-bold tracking-[-0.02em]">
        The rewards this cycle
      </h2>
      <GlassCard className="flex flex-col gap-3 p-4">
        {awards.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {awards.map((a, i) => (
              <li key={i} className="flex min-h-9 items-center gap-2.5">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }} aria-hidden="true">
                  <Gift size={14} weight="fill" />
                </span>
                <span className="min-w-0 flex-1 text-[14px] font-semibold">
                  {i === 0 ? "1st" : i === 1 ? "2nd" : i === 2 ? "3rd" : `${i + 1}th`}
                </span>
                <span className="text-[15px] font-bold tabular-nums">{usd(a)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[14px] font-semibold">No draw at this pool size.</p>
        )}
        <p className="text-[12.5px] leading-[1.4] text-sub">{tier.note}</p>
        {cycle.carryForwardCents > 0 ? (
          <p className="text-[12.5px] leading-[1.4] text-sub">
            {usd(cycle.carryForwardCents)} carries into the next cycle. It stays accounted for; it never quietly becomes
            protocol revenue.
          </p>
        ) : null}
        <p className="text-[12px] leading-[1.4] text-faint">
          With {SAVERS.toLocaleString("en-US")} savers holding equal balances and one reward each, that is a{" "}
          {(chanceBps(tier.recipients, SAVERS) / 100).toFixed(1)}% chance per cycle. Which selection method the programme would
          use is not settled, and needs independent legal and fairness review before it is.
        </p>
      </GlassCard>
    </section>
  );
}

/** The paper's fairness table. The honest answer to the question everyone asks. */
function NeverWin({ cycle }: { cycle: Cycle }) {
  const rows = [50_00, 200_00, 1_000_00, 5_000_00, 10_000_00];
  return (
    <section aria-labelledby="sw-never" className="flex flex-col gap-2.5">
      <h2 id="sw-never" className="text-[17px] font-bold tracking-[-0.02em]">
        What if I never win?
      </h2>
      <GlassCard className="flex flex-col gap-3 p-4">
        <p className="text-[13px] text-sub">
          You still earn. This is the ordinary share, by deposit, for a full cycle at this pool size.
        </p>
        <table className="w-full text-[14px]">
          <thead>
            <tr className="text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-faint">
              <th scope="col" className="pb-1.5 font-semibold">
                Deposit
              </th>
              <th scope="col" className="pb-1.5 text-right font-semibold">
                This cycle
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d} style={{ borderTop: "1px solid var(--line)" }}>
                <td className="py-2 font-semibold tabular-nums">{usd(d)}</td>
                <td className="py-2 text-right tabular-nums">
                  {usd(saverShareCents(d, cycle.tvlCents, cycle.split.saversCents))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[12px] leading-[1.4] text-faint">
          Giving 30% of the yield to rewards means the ordinary share is smaller than plain Earn, which shares 90%. That is the
          trade: a smaller sure thing for a small chance of more. Actual results can be lower, or negative.
        </p>
      </GlassCard>
    </section>
  );
}

function HowCounted() {
  return (
    <section aria-labelledby="sw-weight" className="flex flex-col gap-2.5">
      <h2 id="sw-weight" className="text-[17px] font-bold tracking-[-0.02em]">
        How your balance counts
      </h2>
      <GlassCard className="flex flex-col gap-2 p-4">
        <p className="text-[13px] leading-[1.45] text-sub">
          By time, not by snapshot. $1,000 held all week counts as $1,000. The same $1,000 held half the week counts as $500.
          $7,000 dropped in for a single day counts as $1,000.
        </p>
        <p className="text-[13px] leading-[1.45] text-sub">
          So money parked minutes before the cut-off is worth almost nothing, and a steady $200 beats a last-minute spike.
        </p>
      </GlassCard>
    </section>
  );
}

function BeforeLaunch({ onTerms }: { onTerms: () => void }) {
  return (
    <section aria-labelledby="sw-gate" className="flex flex-col gap-2.5">
      <h2 id="sw-gate" className="text-[17px] font-bold tracking-[-0.02em]">
        What has to happen first
      </h2>
      <GlassCard className="flex flex-col gap-2.5 p-4">
        <ul className="flex flex-col gap-1.5 text-[13.5px] leading-[1.45] text-sub">
          <li>Written legal advice on lottery and gaming law, deposit-taking, pooled investments and consumer promotion.</li>
          <li>A security audit of the vault, the share ledger, the randomness and the reserve.</li>
          <li>Solvency tests, a liquidity policy and a disclosed exit route.</li>
          <li>Shariah review of the underlying yield, the reward funding and eligibility.</li>
        </ul>
        <p className="text-[12.5px] leading-[1.4] text-faint">
          Until all four are done, this stays a prototype. We will not call it risk-free, principal-protected, or not gambling.
        </p>
        <button type="button" onClick={onTerms} className="press flex min-h-11 items-center gap-2 text-[14px] font-bold" style={{ color: "var(--accent)" }}>
          <Info size={18} weight="bold" />
          Terms and eligibility
          <CaretRight size={14} weight="bold" />
        </button>
      </GlassCard>
    </section>
  );
}
