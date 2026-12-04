import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Providers } from "@/components/providers";
import { Aurora } from "@/components/glass/aurora";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Splash Pay", template: "%s · Splash Pay" },
  description: "Pay cafés in stablecoins on Solana. Splash never holds your money.",
  applicationName: "Splash Pay",
  appleWebApp: { capable: true, title: "Splash", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#edf1f0" },
    { media: "(prefers-color-scheme: dark)", color: "#120e0b" },
  ],
};

// Runs before first paint: marks JS as available so rise-in items may start
// hidden. If this never runs, everything simply shows without animation.
// Also applies the saved "Lighter glass" choice before paint.
const bootScript = `(function(){var d=document.documentElement;d.classList.add('js');try{if(localStorage.getItem('splash-blur')==='low')d.dataset.blur='low'}catch(e){}})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <Providers>
          <Aurora />
          <div className="app-frame">{children}</div>
        </Providers>
      </body>
    </html>
  );
}
