import { SubPage } from "@/components/shell/sub-page";
import { HowEarnWorks } from "@/components/grow/how-earn-works";

export const metadata = { title: "How Earn works" };

/**
 * The long answer to "what happens to my money". The short one stays in the
 * About Earn sheet on /grow.
 *
 * Deliberately a server component with no live rate on it: a number here
 * would need a loading and a failure state, and the rate already has a home
 * on /grow where it is read every minute. This page explains the mechanism,
 * which does not change by the minute.
 */
export default function Page() {
  return (
    <SubPage title="How Earn works" back="/grow">
      <HowEarnWorks />
    </SubPage>
  );
}
