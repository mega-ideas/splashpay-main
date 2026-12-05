import { Suspense } from "react";
import { GrowScreen } from "@/components/screens/grow";

export const metadata = { title: "Grow" };

export default function Page() {
  return (
    <Suspense>
      <GrowScreen />
    </Suspense>
  );
}
