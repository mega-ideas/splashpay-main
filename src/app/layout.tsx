import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Inter, Manrope, Plus_Jakarta_Sans } from "next/font/google";
import { Providers } from "@/components/providers";
import { InAppBrowserNotice } from "@/components/shell/in-app-browser-notice";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Splashz", template: "%s · Splashz" },
  description: "Pay cafés in stablecoins on Solana. Splashz never holds your money.",
  applicationName: "Splashz",
  appleWebApp: { capable: true, title: "Splashz", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/icons/apple-180.png", sizes: "180x180", type: "image/png" }],
  },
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

// Fonts for the Lime, Midnight and Coral themes (D56). Not preloaded: Clean
// (Geist) is the default, and a theme's font swaps in when it's picked.
const inter = Inter({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-inter" });
const manrope = Manrope({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-manrope" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-jakarta" });

// Runs before first paint: marks JS as available so rise-in items may start
// hidden (if this never runs, everything simply shows without animation), and
// sets the saved theme (data-palette) so there's no flash of Clean.
const bootScript = `(function(){var d=document.documentElement;d.classList.add('js');var p='clean';try{localStorage.removeItem('splash-blur');var t=localStorage.getItem('splashz-theme');if(t==='lime'||t==='midnight'||t==='coral')p=t}catch(e){}d.setAttribute('data-palette',p)})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable} ${inter.variable} ${manrope.variable} ${jakarta.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <Providers>
          <div className="app-frame">
            <InAppBrowserNotice />
            {children}
          </div>
        </Providers>
      </body>
    </html>
  );
}
