// Which coins Malaysians can buy with ringgit on the two SC-registered
// exchanges the app links to (Hata and Luno Malaysia), and which of them the
// Securities Commission Malaysia's Shariah Advisory Council has ruled on.
// Pure data and lookups: no network, safe on the server and in the browser.
//
// Splash rates no coins itself. A Shariah status here is only ever the SC
// Shariah Advisory Council's own ruling, with its meeting and date. A coin
// with no ruling is "No SC Shariah ruling yet": that is not a verdict.

/** When the lists and rulings below were last checked against their sources. */
export const LISTINGS_CHECKED = "5 Dec 2026";

/** SC "List of Tradeable Digital Assets on Regulated Exchanges in Malaysia and the Shariah Status". */
export const SC_DIGITAL_ASSETS_URL = "https://www.sc.com.my/digital-assets";
/** Hata's Malaysian (MYR) market list. */
export const HATA_MARKET_URL = "https://hata.io/en/my/market/";
/** Luno Malaysia's asset list. */
export const LUNO_ASSETS_URL = "https://www.luno.com/en-my/assets";

/* ---------------------------------------------------------------- rulings */

export interface ShariahRuling {
  /** The SC Shariah Advisory Council meeting number, e.g. 264. */
  meeting: number;
  /** ISO date of the meeting. */
  date: string;
  /** A note shown under the ruling, when the ruling's wording needs one. */
  note: string | null;
}

/** "The ruling names Polygon (MATIC); Hata and Luno apply it to POL." */
export const POL_NOTE = "The ruling names Polygon (MATIC); Hata and Luno apply it to POL.";

/**
 * SC Shariah Advisory Council rulings, by meeting, as listed on
 * sc.com.my/digital-assets (checked 5 Dec 2026). Ids are CoinGecko's.
 */
const RULINGS: ReadonlyArray<{ meeting: number; date: string; ids: readonly string[] }> = [
  { meeting: 234, date: "2020-07-20", ids: ["bitcoin", "ethereum", "ripple", "litecoin"] },
  { meeting: 247, date: "2021-08-23", ids: ["bitcoin-cash"] },
  { meeting: 264, date: "2023-01-12", ids: ["solana", "cardano"] },
  { meeting: 265, date: "2023-02-09", ids: ["chainlink", "uniswap"] },
  // The ruling names "Polygon (MATIC)"; Hata and Luno apply it to POL.
  { meeting: 271, date: "2023-08-10", ids: ["polygon-ecosystem-token", "avalanche-2"] },
  { meeting: 279, date: "2024-05-16", ids: ["polkadot", "cosmos"] },
  { meeting: 280, date: "2024-06-11", ids: ["worldcoin-wld"] },
  { meeting: 286, date: "2024-12-10", ids: ["stellar"] },
];

const NOTES: Readonly<Record<string, string>> = { "polygon-ecosystem-token": POL_NOTE };

/** Every CoinGecko id with an SC Shariah ruling, in meeting order. */
export const SC_RULED_IDS: readonly string[] = RULINGS.flatMap((r) => r.ids);

const RULING_BY_ID: ReadonlyMap<string, ShariahRuling> = new Map(
  RULINGS.flatMap((r) => r.ids.map((id) => [id, { meeting: r.meeting, date: r.date, note: NOTES[id] ?? null }] as const)),
);

/** The SC Shariah Advisory Council's ruling on a coin, or null if it has none. */
export function shariahRuling(id: string): ShariahRuling | null {
  return RULING_BY_ID.get(id) ?? null;
}

export function hasShariahRuling(id: string): boolean {
  return RULING_BY_ID.has(id);
}

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st, 234th, 271st. */
export function ordinal(n: number): string {
  const mod100 = n % 100;
  const suffix = mod100 >= 11 && mod100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** "2023-01-12" as "12 Jan 2023". */
export function formatRulingDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month} ${m[1]}` : iso;
}

/** "SC Shariah Advisory Council, 264th meeting (12 Jan 2023)". */
export function rulingText(r: Pick<ShariahRuling, "meeting" | "date">): string {
  return `SC Shariah Advisory Council, ${ordinal(r.meeting)} meeting (${formatRulingDate(r.date)})`;
}

/* --------------------------------------------------------------- listings */

export interface Listing {
  /** The ticker the exchange shows. */
  symbol: string;
  /** CoinGecko id (checked against the CoinGecko API on 5 Dec 2026). */
  id: string;
}

const L = (symbol: string, id: string): Listing => ({ symbol, id });

/** Hata's MYR market (hata.io/en/my/market), checked 5 Dec 2026. Stablecoins left out: none confirmed. */
export const HATA_LISTINGS: readonly Listing[] = [
  L("BTC", "bitcoin"),
  L("ETH", "ethereum"),
  L("BNB", "binancecoin"),
  L("XRP", "ripple"),
  L("SOL", "solana"),
  L("TRX", "tron"),
  L("HYPE", "hyperliquid"),
  L("DOGE", "dogecoin"),
  L("LINK", "chainlink"),
  L("ADA", "cardano"),
  L("XLM", "stellar"),
  L("NEAR", "near"),
  L("BCH", "bitcoin-cash"),
  L("XAUT", "tether-gold"),
  L("LTC", "litecoin"),
  L("AVAX", "avalanche-2"),
  L("SUI", "sui"),
  L("UNI", "uniswap"),
  // CoinGecko calls it "Gram (prev. Toncoin)".
  L("GRAM", "the-open-network"),
  L("HBAR", "hedera-hashgraph"),
  L("SHIB", "shiba-inu"),
  L("PEPE", "pepe"),
  L("ENA", "ethena"),
  L("AAVE", "aave"),
  L("ALGO", "algorand"),
  L("ONDO", "ondo-finance"),
  L("SKY", "sky"),
  L("MNT", "mantle"),
  L("DOT", "polkadot"),
  L("WLD", "worldcoin-wld"),
  L("ARB", "arbitrum"),
  L("POL", "polygon-ecosystem-token"),
  L("JUP", "jupiter-exchange-solana"),
  L("RENDER", "render-token"),
  L("ATOM", "cosmos"),
  L("INJ", "injective-protocol"),
  L("CAKE", "pancakeswap-token"),
  L("STRK", "starknet"),
  L("ETHFI", "ether-fi"),
  L("PYTH", "pyth-network"),
  L("ZRO", "layerzero"),
  L("TIA", "celestia"),
  L("FET", "fetch-ai"),
  L("TRUMP", "official-trump"),
  L("PENGU", "pudgy-penguins"),
  L("CRV", "curve-dao-token"),
  L("XTZ", "tezos"),
  L("GRASS", "grass"),
  L("SEI", "sei-network"),
  L("VIRTUAL", "virtual-protocol"),
  L("PENDLE", "pendle"),
  L("BONK", "bonk"),
  L("GRT", "the-graph"),
  L("LDO", "lido-dao"),
  L("OP", "optimism"),
  L("FLOKI", "floki"),
  L("COMP", "compound-governance-token"),
  L("ENS", "ethereum-name-service"),
  L("WIF", "dogwifcoin"),
  L("S", "sonic-3"),
  L("TWT", "trust-wallet-token"),
  L("BAT", "basic-attention-token"),
  L("AXS", "axie-infinity"),
  L("SAND", "the-sandbox"),
  L("BR", "bedrock-token"),
  L("EIGEN", "eigenlayer"),
  L("IMX", "immutable-x"),
  L("1INCH", "1inch"),
  L("SNX", "havven"),
  L("GALA", "gala"),
  L("SAFE", "safe"),
  L("DYDX", "dydx-chain"),
  L("ARKM", "arkham"),
  L("HNT", "helium"),
  L("APE", "apecoin"),
  L("IO", "io"),
  L("ENJ", "enjincoin"),
  L("ANKR", "ankr"),
  L("BOME", "book-of-meme"),
  L("BERA", "berachain-bera"),
  L("SIGN", "sign-global"),
  L("NOT", "notcoin"),
  L("APEX", "apex-token-2"),
  L("MANTA", "manta-network"),
  L("MANTRA", "mantra"),
  L("DOGS", "dogs-2"),
  L("CYBER", "cyberconnect"),
  L("CGPT", "chaingpt"),
  L("FIL", "filecoin"),
];

/** Luno Malaysia's assets (luno.com/en-my/assets), checked 5 Dec 2026. Stablecoins left out: none confirmed. */
export const LUNO_LISTINGS: readonly Listing[] = [
  L("BTC", "bitcoin"),
  L("ETH", "ethereum"),
  L("BNB", "binancecoin"),
  L("XRP", "ripple"),
  L("SOL", "solana"),
  L("TRX", "tron"),
  L("HYPE", "hyperliquid"),
  L("LINK", "chainlink"),
  L("ADA", "cardano"),
  L("NEAR", "near"),
  L("XLM", "stellar"),
  L("BCH", "bitcoin-cash"),
  L("LTC", "litecoin"),
  L("UNI", "uniswap"),
  L("AVAX", "avalanche-2"),
  L("XAUT", "tether-gold"),
  L("SUI", "sui"),
  L("GRAM", "the-open-network"),
  L("HBAR", "hedera-hashgraph"),
  L("TAO", "bittensor"),
  L("PAXG", "pax-gold"),
  L("AAVE", "aave"),
  L("ONDO", "ondo-finance"),
  L("SKY", "sky"),
  L("DOT", "polkadot"),
  L("ALGO", "algorand"),
  L("ARB", "arbitrum"),
  L("JUP", "jupiter-exchange-solana"),
  L("POL", "polygon-ecosystem-token"),
  L("ZRO", "layerzero"),
  L("RENDER", "render-token"),
  L("INJ", "injective-protocol"),
  L("ATOM", "cosmos"),
  L("PYTH", "pyth-network"),
  L("TIA", "celestia"),
  L("SEI", "sei-network"),
  L("STRK", "starknet"),
  L("CRV", "curve-dao-token"),
  L("VIRTUAL", "virtual-protocol"),
  L("LDO", "lido-dao"),
  L("IMX", "immutable-x"),
  L("GRT", "the-graph"),
  L("OP", "optimism"),
  L("ENS", "ethereum-name-service"),
  L("S", "sonic-3"),
  L("AXS", "axie-infinity"),
  L("SAND", "the-sandbox"),
  L("APE", "apecoin"),
  L("SNX", "havven"),
  L("HNT", "helium"),
  L("ANKR", "ankr"),
  L("BERA", "berachain-bera"),
];

export type ListingExchange = "hata" | "luno";

/** Display names, in the order buttons and text show them. */
export const LISTING_EXCHANGES: ReadonlyArray<{ key: ListingExchange; name: string }> = [
  { key: "hata", name: "Hata" },
  { key: "luno", name: "Luno" },
];

const HATA_IDS: ReadonlySet<string> = new Set(HATA_LISTINGS.map((l) => l.id));
const LUNO_IDS: ReadonlySet<string> = new Set(LUNO_LISTINGS.map((l) => l.id));

/** Every coin on Hata or Luno, once each: Hata's order, then Luno-only coins. */
export const COIN_LIST: readonly Listing[] = (() => {
  const seen = new Set<string>();
  const out: Listing[] = [];
  for (const l of [...HATA_LISTINGS, ...LUNO_LISTINGS]) {
    if (seen.has(l.id)) continue;
    seen.add(l.id);
    out.push(l);
  }
  return out;
})();

/** CoinGecko ids for the Coins list: everything on Hata or Luno. */
export const COIN_LIST_IDS: readonly string[] = COIN_LIST.map((l) => l.id);

/** Which of Hata and Luno list a coin, in display order. */
export function listedOn(id: string): ListingExchange[] {
  const out: ListingExchange[] = [];
  if (HATA_IDS.has(id)) out.push("hata");
  if (LUNO_IDS.has(id)) out.push("luno");
  return out;
}

/** "Available on: Hata · Luno", "Available on: Hata", or "Not on Hata or Luno". */
export function availabilityText(id: string): string {
  const on = listedOn(id);
  if (on.length === 0) return "Not on Hata or Luno";
  return `Available on: ${on.map((k) => LISTING_EXCHANGES.find((x) => x.key === k)!.name).join(" · ")}`;
}
