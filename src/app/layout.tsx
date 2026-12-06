import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Splashz", template: "%s · Splashz" },
  description: "Pay cafés in stablecoins on Solana. Splashz never holds your money.",
  applicationName: "Splashz",
  appleWebApp: { capable: true, title: "Splashz", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F3F4F7" },
    { media: "(prefers-color-scheme: dark)", color: "#050507" },
  ],
};

// Runs before first paint: marks JS as available so rise-in items may start
// hidden. If this never runs, everything simply shows without animation.
const bootScript = `(function(){var d=document.documentElement;d.classList.add('js');try{localStorage.removeItem('splash-blur')}catch(e){}})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <Providers>
          <div className="app-frame">{children}</div>
        </Providers>
      </body>
    </html>
  );
}
