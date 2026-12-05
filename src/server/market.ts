import "server-only";
import { cgFetch } from "@/server/coingecko";
import { ApiError } from "@/server/errors";
import {
  MYRC_ID,
  RANGE_INFO,
  USD_STABLE_IDS,
  changePct,
  downsample,
  hasPerps,
  isWatchOnly,
  marketsPath,
  pegStatus,
  type CoinDetailResponse,
  type MarketListResponse,
  type MarketRow,
  type Range,
  type Segment,
  type Vs,
} from "@/lib/market";

// Market data from CoinGecko (spec 6: `/coins/markets` with categories and
// `/coins/{id}/market_chart`). Everything goes through `cgFetch`, so the 45 s
// cache and last-good fallback are shared with the rest of the app.
// Display only: none of these numbers ever feed a transaction.

interface CgMarket {
  id: string;
  symbol: string;
  name: string;
  image?: string | null;
  current_price: number | null;
  market_cap?: number | null;
  market_cap_rank?: number | null;
  fully_diluted_valuation?: number | null;
  total_volume?: number | null;
  price_change_percentage_24h?: number | null;
  sparkline_in_7d?: { price?: number[] } | null;
}

interface CgChart {
  prices?: Array<[number, number]>;
}

const SPARK_POINTS = 40;
const CHART_POINTS = 160;

/** Only CoinGecko's own image hosts (next.config remotePatterns), never a placeholder. */
export function safeImage(url: string | null | undefined): string | null {
  if (!url || !/^https:\/\/(coin-images|assets)\.coingecko\.com\//.test(url) || url.includes("missing")) return null;
  return url;
}

function num(n: unknown): number | null {
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function toRow(c: CgMarket): MarketRow | null {
  const price = num(c.current_price);
  if (price === null || typeof c.id !== "string" || typeof c.symbol !== "string") return null;
  const spark = (c.sparkline_in_7d?.price ?? []).filter((n): n is number => num(n) !== null);
  return {
    id: c.id,
    symbol: c.symbol.toUpperCase().slice(0, 12),
    name: String(c.name ?? c.symbol).slice(0, 60),
    image: safeImage(c.image),
    price,
    change24h: num(c.price_change_percentage_24h),
    rank: num(c.market_cap_rank),
    spark: downsample(spark, SPARK_POINTS),
    peg: null,
  };
}

/** The older of two timestamps: a screen is only as fresh as its oldest price. */
function older(a: Date, b: Date): Date {
  return a < b ? a : b;
}

/** One Market list: top coins, the Solana ecosystem, tokenized stocks or stablecoins. */
export async function getMarketList(segment: Segment, vs: Vs): Promise<MarketListResponse> {
  const r = await cgFetch<CgMarket[]>(marketsPath(segment, vs));
  if (!Array.isArray(r.value)) throw new ApiError(502, "CoinGecko sent something we didn't expect. Try again in a minute.");
  let rows = r.value.map(toRow).filter((x): x is MarketRow => x !== null);
  let asOf = r.asOf;
  let stale = r.stale;

  if (segment === "stable") {
    // Peg checks need US$ prices for dollar coins, and RM for MYRC.
    const usd = vs === "usd" ? r : await cgFetch<CgMarket[]>(marketsPath("stable", "usd")).catch(() => null);
    const usdPrice = new Map((Array.isArray(usd?.value) ? usd.value : []).map((c) => [c.id, num(c.current_price)]));
    const myrc = await cgFetch<CgMarket[]>(`/coins/markets?vs_currency=myr&ids=${MYRC_ID}&sparkline=true`).catch(() => null);
    if (usd && usd !== r) {
      asOf = older(asOf, usd.asOf);
      stale = stale || usd.stale;
    }
    rows = rows.map((row) => {
      if (!(USD_STABLE_IDS as readonly string[]).includes(row.id)) return row;
      const p = usdPrice.get(row.id) ?? null;
      const status = p === null ? null : pegStatus(p);
      return status && p !== null ? { ...row, peg: { status, against: "USD" as const, price: p } } : row;
    });
    const m = Array.isArray(myrc?.value) ? myrc.value[0] : undefined;
    const myrcRow = m ? toRow(m) : null;
    if (myrc && myrcRow) {
      // MYRC is priced in RM whichever unit the list shows: its peg is RM 1.
      const status = pegStatus(myrcRow.price);
      rows = [
        { ...myrcRow, peg: status ? { status, against: "MYR", price: myrcRow.price } : null },
        ...rows.filter((x) => x.id !== MYRC_ID),
      ];
      asOf = older(asOf, myrc.asOf);
      stale = stale || myrc.stale;
    }
  }

  return { segment, vs, rows, asOf: asOf.toISOString(), stale, source: "CoinGecko" };
}

/** One coin: price, key stats and the chart for a range. */
export async function getCoinDetail(id: string, vs: Vs, range: Range): Promise<CoinDetailResponse> {
  const [m, chart] = await Promise.all([
    cgFetch<CgMarket[]>(`/coins/markets?vs_currency=${vs}&ids=${encodeURIComponent(id)}&price_change_percentage=24h`),
    cgFetch<CgChart>(`/coins/${encodeURIComponent(id)}/market_chart?vs_currency=${vs}&days=${RANGE_INFO[range].days}`).catch(() => null),
  ]);
  const c = Array.isArray(m.value) ? m.value[0] : undefined;
  const row = c && c.id === id ? toRow(c) : null;
  if (!c || !row) throw new ApiError(404, "CoinGecko doesn't list that coin.");

  const pts = (chart?.value.prices ?? []).filter(
    (p): p is [number, number] => Array.isArray(p) && num(p[0]) !== null && num(p[1]) !== null && p[1] >= 0,
  );
  const points = downsample(pts, CHART_POINTS);
  const asOf = chart ? older(m.asOf, chart.asOf) : m.asOf;

  return {
    id: row.id,
    symbol: row.symbol,
    name: row.name,
    image: row.image,
    rank: row.rank,
    vs,
    range,
    price: row.price,
    change24h: row.change24h,
    marketCap: num(c.market_cap),
    volume24h: num(c.total_volume),
    fdv: num(c.fully_diluted_valuation),
    watchOnly: isWatchOnly(row.id),
    perps: hasPerps(row.id),
    chart: points.length >= 2 ? { points, change: changePct(points.map((p) => p[1])) } : null,
    asOf: asOf.toISOString(),
    stale: m.stale || Boolean(chart?.stale),
    source: "CoinGecko",
  };
}
