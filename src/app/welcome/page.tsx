"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Welcome } from "@/components/onboarding/welcome";
import { rememberBrowsing } from "@/components/onboarding/welcome-gate";
import { useSplashWallet } from "@/components/wallet/wallet-provider";

// The Welcome screen on its own address, for links and tests. Home shows the
// same screen to signed-out visitors.
export default function WelcomePage() {
  const router = useRouter();
  const wallet = useSplashWallet();
  useEffect(() => {
    if (wallet.authenticated) router.replace("/");
  }, [wallet.authenticated, router]);
  return (
    <Welcome
      configured={wallet.configured}
      onStart={wallet.login}
      onBrowse={() => {
        rememberBrowsing();
        router.push("/");
      }}
    />
  );
}
