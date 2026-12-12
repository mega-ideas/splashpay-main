import type { ArtName } from "@/lib/blueprint-assets";
import type { FeatureFlag } from "@/lib/config";

/**
 * Screens that exist as a design only.
 *
 * CLAUDE.md: "Nothing fabricated. Anything not real sits behind a flag and
 * shows 'Coming soon'." Each entry below describes something Splashz cannot
 * do yet — there is no biller, no fund, no order book and no second account
 * to move money between. Keeping them in one registry means the flag, the
 * wording and the "nothing here moves money" promise are stated once and
 * tested once, instead of drifting across eight route files.
 *
 * Adding one here does NOT make it reachable: every route still calls
 * `featureOn(flag)` and 404s when that flag is off, which is how the app
 * already treats perpetuals, collectibles and Shariah funds.
 */
export interface Concept {
  /** Header and <title>. */
  readonly title: string;
  /** The path its route file serves, so tests and nav derive it, not retype it. */
  readonly route: string;
  /** Where the back arrow goes. */
  readonly back: string;
  /** The flag that opens the route. Off means 404, not a stub. */
  readonly flag: FeatureFlag;
  /** Headline inside the Coming soon card. */
  readonly heading: string;
  /** The honest sentence: what it would do, and that it does not do it yet. */
  readonly body: string;
  readonly art: ArtName;
  readonly tone: "gold" | "teal" | "blue" | "green" | "violet" | "pink" | "ink";
  /** Fine print under the card, where a rule asks for one. */
  readonly note?: string;
}

/** The non-custodial line every concept screen repeats, in one place. */
const NON_CUSTODIAL = "Splashz is a non-custodial interface: it doesn't lend, set rates or hold your assets.";

export const CONCEPTS = {
  savings: {
    title: "Savings",
    route: "/savings",
    back: "/more",
    flag: "concepts",
    heading: "Put money aside for a goal",
    body:
      "Name a goal, set an amount, and keep USDC aside for it in your own wallet without locking it away. "
      + "Not built yet: nothing here holds or moves money.",
    art: "savings",
    tone: "green",
    note: NON_CUSTODIAL,
  },
  bills: {
    title: "Bills",
    route: "/bills",
    back: "/more",
    flag: "concepts",
    heading: "Pay a bill from your wallet",
    body:
      "Electricity, water and internet, paid through a licensed payments partner. "
      + "Not built yet, and no biller is connected.",
    art: "bills",
    tone: "blue",
  },
  rewards: {
    title: "Rewards",
    route: "/rewards",
    back: "/more",
    flag: "concepts",
    heading: "Little wins for paying at the table",
    body:
      "Points for ordering at cafés on Splashz, spent on your next kopi. "
      + "Not built yet: no points are issued and nothing can be redeemed.",
    art: "rewards",
    tone: "pink",
  },
  transfer: {
    title: "Transfer",
    route: "/transfer",
    back: "/more",
    flag: "concepts",
    heading: "Move between your own accounts",
    body:
      "Move USDC and MYRC between accounts you own, or out through a licensed payments partner. "
      + "Not built yet, and nothing here moves money.",
    art: "transfer",
    tone: "violet",
    note: NON_CUSTODIAL,
  },
  etfs: {
    title: "ETFs",
    route: "/etfs",
    back: "/trade",
    flag: "concepts",
    heading: "Exchange-traded funds",
    body:
      "Compare what each fund holds, what it charges and who runs it, from a licensed fund manager. "
      + "Not open yet, and nothing here can be bought.",
    art: "etf",
    tone: "teal",
    note: "Each fund would show its licensed fund manager, fees and risks before anyone could invest. Capital is at risk.",
  },
  spot: {
    title: "Spot markets",
    route: "/spot",
    back: "/trade",
    flag: "concepts",
    heading: "Buy and sell at the market price",
    body:
      "Splashz can't place an order yet. Market already shows live prices, with price data by CoinGecko.",
    art: "spot",
    tone: "gold",
    note: NON_CUSTODIAL,
  },
  "card-details": {
    title: "Card details",
    route: "/card/details",
    back: "/card",
    flag: "concepts",
    // D51: the card is a concept with sample data, and this screen must not
    // imply a card exists, a limit applies or anything is lent.
    heading: "Concept with sample data. Splashz Card isn't available",
    body:
      "A card number, freeze and spending controls would live here, funded straight from your own wallet balance. "
      + "Nothing is issued and no card can be used.",
    art: "card",
    tone: "ink",
    note: NON_CUSTODIAL,
  },
  split: {
    title: "Split the table",
    route: "/split",
    // D53. Gated by the existing `split` flag, not `concepts`: /more already
    // links here whenever SPLIT_ENABLED is on, so the route has to exist on
    // that flag or the link 404s.
    back: "/more",
    flag: "split",
    heading: "Split a café bill between friends",
    body:
      "Divide the table's bill and let everyone pay their own share from their own wallet. "
      + "Not built yet: nothing here moves money.",
    art: "bill-split",
    tone: "pink",
  },
} as const satisfies Record<string, Concept>;

export type ConceptId = keyof typeof CONCEPTS;

export const CONCEPT_IDS = Object.keys(CONCEPTS) as ConceptId[];

export const concept = (id: ConceptId): Concept => CONCEPTS[id];
