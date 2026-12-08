import { SubPage } from "@/components/shell/sub-page";
import { CashOutScreen } from "@/components/screens/cash-out";
import { serverEnv } from "@/server/env";

export const metadata = { title: "Cash out" };

export default async function Page({ searchParams }: { searchParams: Promise<{ route?: string }> }) {
  const moneygramFlag = serverEnv().MONEYGRAM_ENABLED?.trim().toLowerCase() === "true";
  // Recipients → "My BLOX" opens with BLOX picked.
  const initialRoute = (await searchParams).route === "blox" ? "blox" : "hata";
  return (
    <SubPage title="Cash out" back="/more">
      <CashOutScreen moneygramFlag={moneygramFlag} initialRoute={initialRoute} />
    </SubPage>
  );
}
