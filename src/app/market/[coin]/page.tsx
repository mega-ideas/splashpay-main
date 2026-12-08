import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { CoinDetailScreen } from "@/components/market/coin-detail";
import { coinIdSchema, parseRange, parseVs } from "@/lib/market";
import { DEFAULT_COUNTRY, parseCountry } from "@/lib/regions";

export const metadata = { title: "Market" };

// Coin detail sits outside the (tabs) group: it's a pushed page with its own
// back button and no bottom bar, like the canvas.
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ coin: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ coin }, q, h] = await Promise.all([params, searchParams, headers()]);
  // The host's IP-country guess (Vercel sets it); the buy sheet starts there and the person can change it.
  const country = parseCountry(h.get("x-vercel-ip-country")) ?? DEFAULT_COUNTRY;
  let id = coin;
  try {
    id = decodeURIComponent(coin);
  } catch {
    notFound();
  }
  if (!coinIdSchema.safeParse(id).success) notFound();
  return <CoinDetailScreen key={id} id={id} initialVs={parseVs(q.vs)} initialRange={parseRange(q.range)} country={country} />;
}
