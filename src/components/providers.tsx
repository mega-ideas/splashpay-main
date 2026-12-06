"use client";

import { ThemeProvider } from "next-themes";
import { MotionConfig } from "motion/react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { WalletProvider } from "@/components/wallet/wallet-provider";
import { PrefsSync } from "@/components/theme/prefs-sync";

gsap.registerPlugin(useGSAP);

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    // data-theme on <html>; System / Light / Dark saved per device; the
    // next-themes inline script sets the attribute before paint (no flash).
    <ThemeProvider attribute="data-theme" defaultTheme="system" enableSystem disableTransitionOnChange>
      <MotionConfig reducedMotion="user">
        <WalletProvider>
          <PrefsSync />
          {children}
        </WalletProvider>
      </MotionConfig>
    </ThemeProvider>
  );
}
