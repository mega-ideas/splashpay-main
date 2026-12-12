import { ConceptPage } from "@/components/shell/concept-page";

export const metadata = { title: "Card details" };

/** Design only — see src/lib/concepts.ts. 404s unless its flag is on. */
export default function Page() {
  return <ConceptPage id="card-details" />;
}
