import { publicConfig } from "@/lib/config";

// One place for the "Network fee" line on every approve sheet, so the copy
// can't claim Splash pays when it doesn't.

export function networkFeeLabel(sponsored: boolean = publicConfig.feesSponsored): string {
  return sponsored ? "Paid by Splashz" : "Under RM 0.01, from your SOL";
}
