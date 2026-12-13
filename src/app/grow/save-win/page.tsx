import { notFound } from "next/navigation";
import { SubPage } from "@/components/shell/sub-page";
import { SaveWin } from "@/components/grow/save-win";
import { featureOn } from "@/server/flags";

export const metadata = { title: "Save & Win" };

/**
 * Save & Win is a prototype: the strategy paper's launch gate (13 Dec 2026,
 * p26) allows "a clearly labeled no-money prototype only" until the legal
 * classification is settled. Off means a 404, not a "Coming soon" screen, so
 * nobody taps into a dead end.
 */
export default function Page() {
  if (!featureOn("saveWin")) notFound();
  return (
    <SubPage title="Save & Win" back="/grow">
      <SaveWin />
    </SubPage>
  );
}
