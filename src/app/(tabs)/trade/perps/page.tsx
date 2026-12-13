import { notFound, redirect } from "next/navigation";
import { featureOn } from "@/server/flags";

export const metadata = { title: "Perpetual" };

export default function Page() {
  // Perpetual moved to Trade's first tab. This route stays so older links and
  // anything bookmarked still land on it rather than a 404.
  if (!featureOn("perps")) notFound();
  redirect("/trade");
}
