import { SubPage } from "@/components/shell/sub-page";
import { RecipientsScreen } from "@/components/screens/recipients";
import { parseSendPrefill } from "@/lib/send-link";

export const metadata = { title: "Recipients" };

type Q = string | string[] | undefined;

// Send's "Change" opens this with `?rm=&token=`; picking someone hands them
// back to /send with the amount and token kept.
export default async function Page({ searchParams }: { searchParams: Promise<{ rm?: Q; token?: Q }> }) {
  const { amount, token } = parseSendPrefill(await searchParams);
  return (
    <SubPage title="Recipients" back={amount || token ? "/send" : "/"}>
      <RecipientsScreen carry={{ rm: amount || undefined, token }} />
    </SubPage>
  );
}
