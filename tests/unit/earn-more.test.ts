import { describe, expect, it } from "vitest";
import { PRICED_POOLS, VAULTS, VENUES, VENUE_ASSETS, rankVenues, upliftBps, type VaultYield } from "@/lib/yields";

const NONE: VaultYield = { apyBps: null, apy30dBps: null, tvlUsd: null, asOf: null };
const at = (apy30dBps: number | null, apyBps: number | null = apy30dBps): VaultYield => ({ apy30dBps, apyBps, tvlUsd: 1, asOf: "2026-12-13T00:00:00.000Z" });

/** Rates by pool id, the way /api/yields hands them over. */
const from = (byPool: Record<string, VaultYield>) => (pool: string) => byPool[pool] ?? NONE;

describe("the Earn more venue list", () => {
  it("only claims to move money where Splashz has a screen for it", () => {
    for (const v of VENUES) {
      if (v.move === null) continue;
      // A "Move here" row must open a route that exists: either a vault's own
      // detail screen or the Stake screen. A row promising a move Splashz
      // cannot make is the one thing this feature must never do.
      const known = VAULTS.some((x) => v.move === `/grow/${x.slug}`) || v.move === "/grow/stake";
      expect(known, `${v.id} moves to ${v.move}`).toBe(true);
    }
    expect(VENUES.filter((v) => v.move !== null).map((v) => v.id)).toEqual(["jupiter-lend-usdc", "jupsol"]);
  });

  it("gives every venue a real pool id and an https link out", () => {
    for (const v of VENUES) {
      expect(v.pool, v.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(v.url, v.id).toMatch(/^https:\/\//);
    }
    // Ids are the React keys and the test handles; duplicates would silently
    // drop a row.
    expect(new Set(VENUES.map((v) => v.id)).size).toBe(VENUES.length);
  });

  it("prices every pool exactly once, vaults and venues together", () => {
    expect(new Set(PRICED_POOLS).size).toBe(PRICED_POOLS.length);
    for (const v of VENUES) expect(PRICED_POOLS).toContain(v.pool);
    for (const v of VAULTS) expect(PRICED_POOLS).toContain(v.pool);
    // Jupiter Lend USDC is both a vault and a venue, and is fetched once: the
    // union of the two is one shorter than the two lists end to end. Since
    // 14 Dec the tokenized funds add their own pools to PRICED_POOLS on top
    // of these, so this counts the overlap rather than the total.
    const shared = new Set([...VAULTS.map((v) => v.pool), ...VENUES.map((v) => v.pool)]);
    expect(shared.size).toBe(VAULTS.length + VENUES.length - 1);
  });

  it("compares like with like: one kind of product per asset group", () => {
    for (const asset of VENUE_ASSETS) {
      const kinds = new Set(VENUES.filter((v) => v.asset === asset).map((v) => v.kind));
      expect(kinds.size, `${asset} mixes ${[...kinds].join(" and ")}`).toBe(1);
    }
  });
});

describe("rankVenues", () => {
  it("puts the best 30-day average first", () => {
    const ranked = rankVenues(
      "SOL",
      from({
        "52bd72a7-9e81-4112-abb4-71673e8de9bf": at(532),
        "3075a746-bdd1-4aac-bcd5-b035abee2622": at(582),
        "b3f93865-5ec8-4662-90a0-11808e0aa2bd": at(562),
        "0e7d0722-9054-4907-8593-567b353c0900": at(509),
      }),
    );
    expect(ranked.map((r) => r.id)).toEqual(["inf", "msol", "jupsol", "jitosol"]);
  });

  it("falls back to today's rate when there is no 30-day average yet", () => {
    const ranked = rankVenues("USDC", from({ "dde4c16c-504d-470b-9404-006287ce0906": at(null, 900), "d783c8df-e2ed-44b4-8317-161ccc1b5f06": at(446) }));
    expect(ranked[0]!.id).toBe("save-usdc");
  });

  it("keeps a venue with no rate, at the bottom: a missing rate is not a zero", () => {
    const ranked = rankVenues("USDC", from({ "d783c8df-e2ed-44b4-8317-161ccc1b5f06": at(446) }));
    expect(ranked).toHaveLength(VENUES.filter((v) => v.asset === "USDC").length);
    expect(ranked[0]!.id).toBe("jupiter-lend-usdc");
    expect(ranked.at(-1)!.apy30dBps).toBeNull();
  });

  it("returns every venue for the asset and nothing from the other one", () => {
    for (const asset of VENUE_ASSETS) {
      const ranked = rankVenues(asset, () => NONE);
      expect(ranked.every((r) => r.asset === asset)).toBe(true);
      expect(ranked).toHaveLength(VENUES.filter((v) => v.asset === asset).length);
    }
  });
});

describe("upliftBps", () => {
  const ours = (apy30dBps: number | null) => ({ move: "/grow/x", apy30dBps, apyBps: apy30dBps });
  const theirs = (apy30dBps: number | null) => ({ move: null, apy30dBps, apyBps: apy30dBps });

  it("is the gap in basis points when somewhere else pays more", () => {
    expect(upliftBps([theirs(582), theirs(562), ours(532)])).toBe(50);
  });

  it("is null when Splashz's own venue is already the best", () => {
    expect(upliftBps([ours(600), theirs(582)])).toBeNull();
  });

  it("is null when either side has no rate, rather than guessing one", () => {
    expect(upliftBps([theirs(582), ours(null)])).toBeNull();
    expect(upliftBps([theirs(null), ours(532)])).toBeNull();
    expect(upliftBps([])).toBeNull();
  });

  it("is null when there is nothing Splashz can move money to", () => {
    expect(upliftBps([theirs(582), theirs(500)])).toBeNull();
  });

  it("ignores a tie: no gap is not a gap", () => {
    expect(upliftBps([ours(532), theirs(532)])).toBeNull();
  });
});
