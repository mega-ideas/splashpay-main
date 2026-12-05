import { notFound } from "next/navigation";
import { SubPage } from "@/components/shell/sub-page";
import { AssetDetailScreen } from "@/components/screens/asset-detail";
import type { TokenSymbol } from "@/lib/solana/tokens";

const SYMBOLS: readonly TokenSymbol[] = ["USDC", "USDT", "MYRC"];

function parse(raw: string): TokenSymbol | null {
  const s = decodeURIComponent(raw).toUpperCase();
  return (SYMBOLS as readonly string[]).includes(s) ? (s as TokenSymbol) : null;
}

export async function generateMetadata({ params }: { params: Promise<{ symbol: string }> }) {
  const symbol = parse((await params).symbol);
  return { title: symbol ?? "Coin" };
}

export default async function Page({ params }: { params: Promise<{ symbol: string }> }) {
  const symbol = parse((await params).symbol);
  if (!symbol) notFound();
  return (
    <SubPage title={symbol} back="/assets">
      <AssetDetailScreen symbol={symbol} />
    </SubPage>
  );
}
