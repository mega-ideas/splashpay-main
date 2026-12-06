// Detects a social or messaging app's built-in browser (a "webview"). Sign-in
// with Google is refused there, and passkeys and pop-ups often fail without
// an error, so Splashz asks the user to open the page in their phone's
// browser instead. Detection is by user agent only; nothing is stored or sent.

export type InAppBrowser = {
  /** Android can hand the page to the default browser with an intent link. */
  platform: "ios" | "android" | "other";
};

// Tokens these apps add to their webview's user agent. Checked 7 Dec 2026
// against published user-agent lists; brand names stay in code, never in UI.
const WEBVIEW_TOKENS = [
  /\bInstagram\b/i,
  /\bFBAN\/|\bFBAV\/|\bFB_IAB\//, // Facebook, Messenger
  /\bBytedanceWebview\b|\bmusical_ly\b|\bTikTok\b/i,
  /\bLine\/\d/i,
  /\bLinkedInApp\b/i,
  /\bSnapchat\b/i,
  /\bTwitter for (iPhone|Android)\b/i,
  /\bMicroMessenger\b/i, // WeChat
  /\bGSA\/\d/, // Google app's own browser on iOS
];

export function detectInAppBrowser(ua: string | null | undefined): InAppBrowser | null {
  if (!ua) return null;
  const ios = /\b(iPhone|iPad|iPod)\b/.test(ua);
  const android = /\bAndroid\b/.test(ua);
  const platform: InAppBrowser["platform"] = ios ? "ios" : android ? "android" : "other";

  if (WEBVIEW_TOKENS.some((re) => re.test(ua))) return { platform };
  // A plain Android WebView marks itself with "; wv)". Chrome Custom Tabs
  // (how most Android apps open links) don't, and they work fine.
  if (android && /;\s*wv\)/.test(ua)) return { platform };
  return null;
}

/**
 * An Android intent link that opens this page in the phone's default browser.
 * Only https pages, so a crafted URL can't become a different scheme.
 */
export function androidBrowserIntent(href: string): string | null {
  let u: URL;
  try {
    u = new URL(href);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const target = `${u.host}${u.pathname}${u.search}`;
  const fallback = encodeURIComponent(u.toString());
  return `intent://${target}#Intent;scheme=https;action=android.intent.action.VIEW;S.browser_fallback_url=${fallback};end`;
}
