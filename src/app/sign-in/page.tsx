"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Welcome } from "@/components/onboarding/welcome";
import { rememberBrowsing } from "@/components/onboarding/welcome-gate";
import { useSplashWallet } from "@/components/wallet/wallet-provider";

// The Sign in screen on its own address: where the landing page's
// "Open Splashz" lands, and what /welcome redirects to. Home shows the same
// screen to signed-out visitors.
export default function SignInPage() {
  const router = useRouter();
  const wallet = useSplashWallet();
  useEffect(() => {
    if (wallet.authenticated) router.replace("/");
  }, [wallet.authenticated, router]);
  return (
    <Welcome
      configured={wallet.configured}
      onBrowse={() => {
        rememberBrowsing();
        router.push("/");
      }}
    />
  );
}
