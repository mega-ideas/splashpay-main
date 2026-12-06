import type { Metadata } from "next";
import { PrintCodes } from "@/components/business/print-codes";
import { getDemoShop } from "@/server/shops-directory";
import { publicConfig } from "@/lib/config";
import { clampTables } from "@/lib/shops";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Print table codes" };

// A print sheet: every table QR plus one takeaway QR, each labelled with the
// shop's name and table. The owner's own shop once they've sent their
// details; otherwise the labelled demo shop as an example. `?tables=` is the
// count from the Tables step (1 to 20).

export default async function PrintTableCodesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const raw = Array.isArray(sp.tables) ? sp.tables[0] : sp.tables;
  const demo = await getDemoShop().catch(() => null);
  return (
    <PrintCodes
      appUrl={publicConfig.appUrl}
      tables={clampTables(raw ?? 8)}
      demo={demo && demo.shop.isDemo ? { slug: demo.shop.slug } : null}
    />
  );
}
