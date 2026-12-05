import type { Metadata } from "next";
import { SubPage } from "@/components/shell/sub-page";
import { ShopsScreen } from "@/components/shops/shops-screen";
import { nearSchema } from "@/lib/shops";

export const metadata: Metadata = { title: "Shops on Splash" };

export default async function ShopsPage({ searchParams }: { searchParams: Promise<{ near?: string | string[] }> }) {
  const { near } = await searchParams;
  const parsed = typeof near === "string" && near.trim() ? nearSchema.safeParse(near) : null;
  return (
    <SubPage title="Shops on Splash">
      <ShopsScreen near={parsed?.success ? parsed.data : null} />
    </SubPage>
  );
}
