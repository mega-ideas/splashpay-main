import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Bricolage_Grotesque, Inter, Manrope, Plus_Jakarta_Sans } from "next/font/google";
import { Providers } from "@/components/providers";
import { FloatingZeke } from "@/components/shell/floating-zeke";
import { InAppBrowserNotice } from "@/components/shell/in-app-browser-notice";
import { CARD_COLORS, CARD_KEY, DEFAULT_PALETTE, PALETTE_KEY, PALETTES } from "@/lib/prefs";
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
// Clean's display face: the balance and screen titles, nothing else. Picked
// for the slightly hand-cut, humanist feel it keeps at large sizes - this is
// a first wallet for people who have never held crypto, and it should read
// closer to a friendly bank than to a terminal. Preloaded, unlike the theme
// fonts below, because Clean is the default and the balance is the first
// thing painted.
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], display: "swap", variable: "--font-bricolage" });
const inter = Inter({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-inter" });
const manrope = Manrope({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-manrope" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-jakarta" });

// Runs before first paint: marks JS as available so rise-in items may start
// hidden (if this never runs, everything simply shows without animation), and
// sets the saved theme (data-palette) and the chosen card colour (data-card,
// absent while the card follows the theme) so there's no flash of Clean.
//
// The names come from PALETTES, so a theme added there is honoured here too —
// hard-coding them is how a new theme ends up flashing Clean on every load.
const SAVED_PALETTES = JSON.stringify(PALETTES.filter((p) => p !== DEFAULT_PALETTE));
const bootScript = `(function(){var d=document.documentElement;d.classList.add('js');var p=${JSON.stringify(DEFAULT_PALETTE)};try{localStorage.removeItem('splash-blur');var t=localStorage.getItem(${JSON.stringify(PALETTE_KEY)});if(${SAVED_PALETTES}.indexOf(t)>=0)p=t}catch(e){}d.setAttribute('data-palette',p);try{var c=localStorage.getItem(${JSON.stringify(CARD_KEY)});if(${JSON.stringify([...CARD_COLORS])}.indexOf(c)>=0)d.setAttribute('data-card',c)}catch(e){}})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable} ${bricolage.variable} ${inter.variable} ${manrope.variable} ${jakarta.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <Providers>
          <div className="app-frame">
            <InAppBrowserNotice />
            {children}
            {/* D47: off by default, turned on in Profile. Renders nothing at all
                until someone asks for it. */}
            <FloatingZeke />
          </div>
        </Providers>
      </body>
    </html>
  );
}
