import { addressParts, sharedEnds } from "@/lib/lookalike";

/**
 * A whole address in groups of four, so it can be checked character by
 * character. With `other`, the start and end that match it are dimmed and
 * the middle that differs is bold and underlined.
 */
export function AddressText({ address, other }: { address: string; other?: string }) {
  const parts = other ? addressParts(address, other) : [{ text: address, same: false }];
  // Each character with its part, then groups of four that never break apart.
  const chars = parts.flatMap((p) => [...p.text].map((ch) => ({ ch, same: p.same })));
  const groups: (typeof chars)[] = [];
  for (let i = 0; i < chars.length; i += 4) groups.push(chars.slice(i, i + 4));
  const style = (same: boolean) => (other ? (same ? "text-sub" : "font-bold text-red underline decoration-2 underline-offset-[3px]") : undefined);
  return (
    <span className="font-mono text-[14px] leading-6" aria-label={address}>
      <span aria-hidden="true">
        {groups.map((g, n) => (
          <span key={n} className="mr-[0.4em] inline-block whitespace-nowrap">
            {g.map((c, k) => (
              <span key={k} data-part={other ? (c.same ? "same" : "different") : undefined} className={style(c.same)}>
                {c.ch}
              </span>
            ))}
          </span>
        ))}
      </span>
    </span>
  );
}

/**
 * Side by side: the address the user entered and the known one it imitates.
 * Shown under a lookalike warning so the difference is plain to see.
 */
export function AddressCompare({ candidate, candidateLabel, known, knownLabel }: { candidate: string; candidateLabel: string; known: string; knownLabel: string }) {
  const { start, end } = sharedEnds(candidate, known);
  const same = start && end ? "Same start and end." : start ? "Same start." : "Same end.";
  return (
    <div role="group" aria-label="Compare the two addresses" className="glass p-3.5" style={{ borderRadius: 18 }}>
      <dl className="space-y-2.5">
        <div>
          <dt className="text-[12px] font-semibold text-sub">{candidateLabel}</dt>
          <dd>
            <AddressText address={candidate} other={known} />
          </dd>
        </div>
        <div>
          <dt className="text-[12px] font-semibold text-sub">{knownLabel}</dt>
          <dd>
            <AddressText address={known} other={candidate} />
          </dd>
        </div>
      </dl>
      <p className="mt-2.5 text-[12px] text-sub">
        {same} The <span className="font-bold text-red underline decoration-2 underline-offset-[3px]">underlined middle</span> is different.
      </p>
    </div>
  );
}
