import { redirect } from "next/navigation";

// Appearance moved into Profile → Theme (D56).
export default function Page() {
  redirect("/me/theme");
}
