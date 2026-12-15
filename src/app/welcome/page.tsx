import { redirect } from "next/navigation";

// The screen is called Sign in and lives at /sign-in (16 Dec 2026). This
// address stays because it is the one the first landing pages and the QR
// material were built against, and a printed link cannot be reissued.
export default function WelcomeRedirect() {
  redirect("/sign-in");
}
