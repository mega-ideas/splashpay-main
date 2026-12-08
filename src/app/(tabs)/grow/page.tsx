import { Suspense } from "react";
import { GrowScreen } from "@/components/screens/grow";

export const metadata = { title: "Earn" };

export default function Page() {
  return (
    <Suspense>
      <GrowScreen />
    </Suspense>
  );
}
