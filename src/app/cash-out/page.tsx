import { SubPage } from "@/components/shell/sub-page";
import { CashOutScreen } from "@/components/screens/cash-out";

export const metadata = { title: "Cash out" };

export default async function Page({ searchParams }: { searchParams: Promise<{ route?: string }> }) {
  // Recipients → "My BLOX" opens with BLOX picked.
  const initialRoute = (await searchParams).route === "blox" ? "blox" : "hata";
  return (
    <SubPage title="Cash out" back="/more">
      <CashOutScreen initialRoute={initialRoute} />
    </SubPage>
  );
}
