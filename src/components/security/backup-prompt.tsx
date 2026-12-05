"use client";

import { useState } from "react";
import { Lifebuoy } from "@phosphor-icons/react";
import { Orb } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { BackupOptions, useBackupLinker, usePrivyMethods } from "@/components/security/privy-link";
import type { MethodType } from "@/components/security/methods";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useStored } from "@/lib/client/storage";
import { backupSnoozeKey, parseSnooze, shouldShowBackupPrompt, snoozeUntilTomorrow } from "@/lib/backup-prompt";
import { publicConfig } from "@/lib/config";

const LOSE: Record<MethodType, string> = {
  google_oauth: "Google account",
  apple_oauth: "Apple account",
  email: "email",
  passkey: "passkey",
};

/**
 * "Add a backup sign-in" (spec 5.7a). Shows over Home when the balance is
 * over RM 500 and there's only one sign-in method. "Remind me tomorrow"
 * hides it until the next day; it keeps coming back until a second sign-in
 * is linked. Renders nothing when Privy isn't set up.
 */
export function BackupPromptSheet({ balanceSen }: { balanceSen: bigint | null }) {
  if (!publicConfig.privyAppId) return null;
  return <PrivyBackupPrompt balanceSen={balanceSen} />;
}

function PrivyBackupPrompt({ balanceSen }: { balanceSen: bigint | null }) {
  const wallet = useSplashWallet();
  const methods = usePrivyMethods();
  const key = backupSnoozeKey(wallet.address ?? "none");
  const stored = parseSnooze(useStored("local", key));
  const [snoozedNow, setSnoozedNow] = useState<number | null>(null);
  const [closed, setClosed] = useState(false);
  const [now] = useState(() => Date.now());
  const { link, error } = useBackupLinker();

  const open =
    wallet.authenticated &&
    !closed &&
    shouldShowBackupPrompt({ balanceSen, signInMethods: methods.length, snoozedUntil: snoozedNow ?? stored, now });

  function remindTomorrow() {
    const until = snoozeUntilTomorrow(Date.now()).getTime();
    try {
      localStorage.setItem(key, String(until));
    } catch {
      /* private mode: snooze for this visit only */
    }
    setSnoozedNow(until);
  }

  const only = methods[0];
  return (
    <Sheet open={open} onClose={() => setClosed(true)} title="Add a backup sign-in">
      <div className="flex items-center gap-3">
        <Orb tone="teal" size="lg">
          <Lifebuoy size={26} weight="fill" />
        </Orb>
        <p className="text-[20px] font-bold leading-tight">Add a backup sign-in</p>
      </div>
      <p className="mt-3 text-[15px] text-sub">
        You now hold over RM 500. If you ever lose your {only ? LOSE[only.type] : "sign-in"}, a second sign-in is the only way back into your wallet.
      </p>
      <div className="mt-3">
        <BackupOptions linked={methods.map((m) => m.type)} onPick={link} />
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-[13px] font-semibold text-red">
          {error}
        </p>
      ) : null}
      <PillButton variant="ghost" className="mt-2 w-full" onClick={remindTomorrow}>
        Remind me tomorrow
      </PillButton>
    </Sheet>
  );
}
