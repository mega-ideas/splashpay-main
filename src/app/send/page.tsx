import { SubPage } from "@/components/shell/sub-page";
import { SendScreen } from "@/components/screens/send";
import { parseSendPrefill } from "@/lib/send-link";

export const metadata = { title: "Send" };

type Q = string | string[] | undefined;

// `?to=<handle>&rm=<50.00>&token=<USDC|USDT|MYRC>` prefill the screen
// (Recipients, Zeke, Assets link here). Read on the server so the screen
// hydrates in one piece with the rise-in. Bad values are simply dropped.
export default async function Page({ searchParams }: { searchParams: Promise<{ to?: Q; rm?: Q; token?: Q }> }) {
  const prefill = parseSendPrefill(await searchParams);
  return (
    <SubPage title="Send" back="/">
      <SendScreen initialTo={prefill.to} initialAmount={prefill.amount} initialToken={prefill.token} />
    </SubPage>
  );
}
