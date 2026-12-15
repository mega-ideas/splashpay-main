import { describe, expect, it } from "vitest";
import { BLUEPRINT_ART } from "@/lib/blueprint-assets";
import { CONCEPTS, CONCEPT_IDS, concept } from "@/lib/concepts";

// The design-only screens. Their whole point is that they promise nothing, so
// the promises are checked here rather than once per route file: a new entry
// in src/lib/concepts.ts has to pass all of this before it can ship.

const entries = CONCEPT_IDS.map((id) => [id, concept(id)] as const);

describe("the concept registry", () => {
  it("has an entry for every id, and no id without an entry", () => {
    expect(CONCEPT_IDS.length).toBe(Object.keys(CONCEPTS).length);
    expect(CONCEPT_IDS.length).toBeGreaterThan(0);
    for (const id of CONCEPT_IDS) expect(concept(id)).toBeTruthy();
  });

  it("points every entry at art that exists", () => {
    for (const [id, c] of entries) {
      expect(BLUEPRINT_ART[c.art], `${id} -> ${c.art}`).toBeTruthy();
    }
  });

  it("sends every back arrow to a route, not a dead string", () => {
    for (const [id, c] of entries) {
      expect(c.back, id).toMatch(/^\/[a-z/-]*$/);
    }
  });
});

describe("every concept says it is not built", () => {
  // The one thing a reader must take away. Without a line like this the
  // screen reads as a feature that happens to be empty.
  const NOT_YET = /not (built|open) yet|isn't available|can't place an order yet/i;

  it.each(entries)("%s admits it does nothing yet", (_id, c) => {
    expect(`${c.heading} ${c.body}`).toMatch(NOT_YET);
  });

  it.each(entries)("%s never implies money moves", (_id, c) => {
    const text = `${c.heading} ${c.body} ${c.note ?? ""}`;
    // No figure of any kind: a sample balance or rate is the exact thing
    // CLAUDE.md's "nothing fabricated" rule forbids on an unbuilt screen.
    expect(text).not.toMatch(/RM\s?\d|US\$\s?\d|\d+(\.\d+)?\s?%/);
    expect(text).not.toMatch(/\byour balance is\b|\byou (have|earned)\b/i);
  });
});

describe("copy rules from CLAUDE.md", () => {
  const all = entries.map(([, c]) => `${c.title} ${c.heading} ${c.body} ${c.note ?? ""}`).join("\n");

  it("never writes 'Pay a supplier'", () => {
    expect(all).not.toMatch(/pay a supplier/i);
  });

  it("never calls anything Shariah compliant", () => {
    expect(all).not.toMatch(/shariah[- ]compliant/i);
  });

  it("never says Credit or Loan", () => {
    expect(all).not.toMatch(/\bsplashz credit\b|\bloan\b/i);
  });

  it("never claims Splashz holds money", () => {
    expect(all).not.toMatch(/\bwe hold your|holds? your (funds|money)\b/i);
  });

  it("says 'licensed payments partner' wherever a partner is mentioned", () => {
    for (const [id, c] of entries) {
      const text = `${c.heading} ${c.body} ${c.note ?? ""}`;
      for (const m of text.matchAll(/\bpartner\b/gi)) {
        const before = text.slice(Math.max(0, m.index - 30), m.index);
        expect(before, `${id}: a bare "partner"`).toMatch(/licensed payments $/i);
      }
    }
  });

  it("names no fund manager, only a licensed one", () => {
    for (const [id, c] of entries) {
      const text = `${c.heading} ${c.body} ${c.note ?? ""}`;
      for (const m of text.matchAll(/\bfund manager\b/gi)) {
        const before = text.slice(Math.max(0, m.index - 12), m.index);
        expect(before, `${id}: a bare "fund manager"`).toMatch(/licensed $/i);
      }
    }
  });
});

describe("the card concept (D51)", () => {
  const card = concept("card-details");

  it("carries the exact banner", () => {
    expect(card.heading).toBe("Concept with sample data. Splashz Card isn't available");
  });

  it("carries the exact fine print", () => {
    expect(card.note).toBe(
      "Splashz is a non-custodial interface: it doesn't lend, set rates or hold your assets.",
    );
  });

  it("offers nothing to apply for or borrow", () => {
    expect(`${card.heading} ${card.body}`).not.toMatch(/\bapply|borrow|get (the |a )?card\b/i);
  });
});

describe("flags", () => {
  it("gates everything unbuilt on `concepts`", () => {
    for (const [, c] of entries) expect(c.flag).toBe("concepts");
  });

  it("no longer counts Split the table among them", () => {
    // D53 shipped on 15 Dec 2026: a table's bill really is divided into one
    // real order per person, so /split is a screen of its own on SPLIT_ENABLED
    // and not a "Coming soon" card. A concept entry here would say the
    // opposite of what the app now does.
    expect(entries.map(([id]) => id)).not.toContain("split");
  });

  it("is off by default, so none of these routes exists unless asked for", () => {
    // Mirrors src/lib/config.ts: the flag is only on for the exact string
    // "true", so an unset or mistyped value leaves the screens gone.
    expect(process.env.NEXT_PUBLIC_CONCEPTS_ENABLED === "true").toBe(false);
  });
});
