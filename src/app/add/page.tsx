import { SubPage } from "@/components/shell/sub-page";
import { AddMoney } from "@/components/screens/add-money";

export const metadata = { title: "Add money" };

// `?guide=hata|blox` opens that exchange's step-by-step guide (Link wallet points here).
export default async function Page({ searchParams }: { searchParams: Promise<{ guide?: string | string[] }> }) {
  const { guide } = await searchParams;
  return (
    <SubPage title="Add money" back="/">
      <AddMoney initialGuide={guide === "hata" || guide === "blox" ? guide : null} />
    </SubPage>
  );
}
