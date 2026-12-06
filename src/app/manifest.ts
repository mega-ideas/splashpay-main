import type { MetadataRoute } from "next";

// Lets "Add to Home Screen" install Splashz as a full-screen app with its own
// icon. There's no service worker: money screens always load fresh.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Splashz",
    short_name: "Splashz",
    description: "Pay cafés in stablecoins on Solana. Splashz never holds your money.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    // Clean theme page colours (spec 7a), matching the viewport themeColor.
    background_color: "#f3f4f7",
    theme_color: "#f3f4f7",
    categories: ["finance"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
