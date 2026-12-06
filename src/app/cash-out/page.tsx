import { SubPage } from "@/components/shell/sub-page";
import { CashOutScreen } from "@/components/screens/cash-out";
import { serverEnv } from "@/server/env";

export const metadata = { title: "Cash out" };

export default function Page() {
  const moneygramFlag = serverEnv().MONEYGRAM_ENABLED?.trim().toLowerCase() === "true";
  return (
    <SubPage title="Cash out" back="/assets">
      <CashOutScreen moneygramFlag={moneygramFlag} />
    </SubPage>
  );
}
