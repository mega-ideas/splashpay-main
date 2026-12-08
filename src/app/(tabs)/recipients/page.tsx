import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { RiseIn } from "@/components/glass/rise";
import { TabHeader } from "@/components/shell/tab-header";
import { RecipientsScreen } from "@/components/screens/recipients";
import { parseSendPrefill } from "@/lib/send-link";

export const metadata = { title: "Recipients" };

type Q = string | string[] | undefined;

// A tab in Pay mode. Send's "Change" opens this with `?rm=&token=`; then Back
// returns to /send, and picking someone hands them back with the amount and
// token kept.
export default async function Page({ searchParams }: { searchParams: Promise<{ rm?: Q; token?: Q }> }) {
  const { amount, token } = parseSendPrefill(await searchParams);
  const fromSend = Boolean(amount || token);
  return (
    <RiseIn className="flex flex-col gap-4">
      <TabHeader
        title="Recipients"
        lead={
          fromSend ? (
            <Link href="/send" aria-label="Back" className="glass press grid h-12 w-12 shrink-0 place-items-center rounded-full" style={{ borderRadius: 999 }}>
              <ArrowLeft size={22} />
            </Link>
          ) : null
        }
      />
      <RecipientsScreen carry={{ rm: amount || undefined, token }} />
    </RiseIn>
  );
}
