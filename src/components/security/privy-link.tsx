"use client";

import { useState } from "react";
import { usePrivy, useLinkAccount } from "@privy-io/react-auth";
import { CaretRight } from "@phosphor-icons/react";
import { Orb } from "@/components/glass/orb";
import { METHOD, backupOptionsFor, isMethod, type BackupMethod, type MethodType } from "@/components/security/methods";
import { cn } from "@/lib/cn";

// The only Splash code that talks to Privy about sign-in methods. Render it
// only when NEXT_PUBLIC_PRIVY_APP_ID is set (inside PrivyProvider). Privy's
// own windows handle Google, Apple, email codes and passkeys; Splash only
// asks Privy to open them and reads back which methods are linked.

export interface LinkedMethod {
  key: string;
  type: MethodType;
  label: string;
  /** The email, or what Privy knows about the passkey's device. */
  detail: string | null;
}

type Account = { type: string } & Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Sign-in methods from Privy's linked accounts (wallets left out). */
export function linkedMethods(accounts: readonly Account[]): LinkedMethod[] {
  return accounts
    .filter((a): a is Account & { type: MethodType } => isMethod(a.type))
    .map((a, i) => {
      const detail =
        a.type === "email"
          ? str(a.address)
          : a.type === "passkey"
            ? (str(a.authenticatorName) ?? ([str(a.createdWithDevice), str(a.createdWithOs)].filter(Boolean).join(" · ") || null))
            : str(a.email);
      return { key: `${a.type}-${str(a.credentialId) ?? str(a.subject) ?? str(a.address) ?? i}`, type: a.type, label: METHOD[a.type].label, detail };
    });
}

export function usePrivyMethods(): LinkedMethod[] {
  const { user } = usePrivy();
  return linkedMethods((user?.linkedAccounts ?? []) as unknown as Account[]);
}

/** Opens Privy's own link flow for a backup method. */
export function useBackupLinker(onLinked?: () => void) {
  const [error, setError] = useState<string | null>(null);
  const { linkPasskey, linkEmail, linkApple, linkGoogle } = useLinkAccount({
    onSuccess: () => {
      setError(null);
      onLinked?.();
    },
    onError: (code) => {
      // Closing Privy's window isn't an error worth showing.
      if (String(code) === "exited_link_flow") return;
      setError(String(code) === "linked_to_another_user" ? "That sign-in already belongs to another account." : "That didn't link. Try again or pick another way.");
    },
  });
  const link = (m: BackupMethod) => {
    setError(null);
    if (m === "passkey") linkPasskey();
    else if (m === "email") linkEmail();
    else if (m === "apple") linkApple();
    else linkGoogle();
  };
  return { link, error };
}

/** The list of ways to add a backup sign-in (shared by Security and the backup prompt). */
export function BackupOptions({ linked, onPick }: { linked: readonly string[]; onPick: (m: BackupMethod) => void }) {
  const options = backupOptionsFor(linked);
  return (
    <ul aria-label="Ways to add a backup sign-in" className="flex flex-col">
      {options.map((o, i) => (
        <li key={o.id} className={cn(i > 0 && "border-t border-line")}>
          <button type="button" onClick={() => onPick(o.id)} className="press flex min-h-16 w-full items-center gap-3 py-2 text-left">
            <Orb tone="teal" size="md">
              <o.Icon size={20} weight="fill" />
            </Orb>
            <span className="flex-1">
              <span className="block text-[16px] font-semibold">{o.title}</span>
              <span className="block text-[13px] text-sub">{o.sub}</span>
            </span>
            <CaretRight size={16} className="text-sub" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}
