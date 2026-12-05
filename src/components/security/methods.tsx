import { EnvelopeSimple, Fingerprint, UserCircle } from "@phosphor-icons/react";
import { publicConfig } from "@/lib/config";

// Sign-in methods Splash offers (Privy: Google, email, passkey, and Apple once
// NEXT_PUBLIC_PRIVY_APPLE_ENABLED is on). The icons are generic glyphs: no
// third-party logos (CLAUDE.md).

export type MethodType = "google_oauth" | "apple_oauth" | "email" | "passkey";
export type BackupMethod = "passkey" | "email" | "apple" | "google";

export const METHOD: Record<MethodType, { label: string; Icon: typeof Fingerprint }> = {
  google_oauth: { label: "Google", Icon: UserCircle },
  apple_oauth: { label: "Apple", Icon: UserCircle },
  email: { label: "Email", Icon: EnvelopeSimple },
  passkey: { label: "Passkey", Icon: Fingerprint },
};

export const isMethod = (t: string): t is MethodType => t in METHOD;

/** Backup options, best first. A passkey can always be added (another device). */
const ALL_BACKUP_OPTIONS: Array<{ id: BackupMethod; type: MethodType; title: string; sub: string; Icon: typeof Fingerprint }> = [
  { id: "passkey", type: "passkey", title: "Passkey on another device", sub: "Your iPad, Mac or another phone", Icon: Fingerprint },
  { id: "email", type: "email", title: "Email", sub: "A code to your inbox", Icon: EnvelopeSimple },
  { id: "apple", type: "apple_oauth", title: "Apple", sub: "Sign in with your Apple account", Icon: UserCircle },
  { id: "google", type: "google_oauth", title: "Google", sub: "Sign in with your Google account", Icon: UserCircle },
];

export const BACKUP_OPTIONS = ALL_BACKUP_OPTIONS.filter((o) => o.id !== "apple" || publicConfig.privyApple);

/** The options still worth offering, given what's already linked. */
export function backupOptionsFor(linked: readonly string[]) {
  return BACKUP_OPTIONS.filter((o) => o.id === "passkey" || !linked.includes(o.type));
}
