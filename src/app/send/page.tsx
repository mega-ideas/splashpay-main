import { SubPage } from "@/components/shell/sub-page";
import { SendScreen } from "@/components/screens/send";

export const metadata = { title: "Send" };

// `?to=<handle>` prefills the recipient (Recipients and Zeke link here). It's
// read on the server so the screen hydrates in one piece with the rise-in.
export default async function Page({ searchParams }: { searchParams: Promise<{ to?: string | string[] }> }) {
  const { to } = await searchParams;
  return (
    <SubPage title="Send" back="/">
      <SendScreen initialTo={typeof to === "string" ? to : ""} />
    </SubPage>
  );
}
