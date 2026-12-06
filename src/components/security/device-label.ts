// "Chrome on Android" for Security → Devices. Pure, so the unit tests can run
// it: the screen passes navigator.userAgentData (where the browser has it) and
// navigator.userAgent. Only this device is ever shown: Privy doesn't list
// other sessions, so Splash doesn't claim to know them.

export interface UaBrand {
  brand: string;
  version?: string;
}

export interface UaData {
  brands?: UaBrand[];
  platform?: string;
  mobile?: boolean;
}

const BRAND_NAME: Record<string, string> = {
  "Google Chrome": "Chrome",
  "Microsoft Edge": "Edge",
  "Opera GX": "Opera",
  HeadlessChrome: "Chrome",
};

function fromUaData(d: UaData | null | undefined): { browser: string | null; os: string | null } {
  if (!d) return { browser: null, os: null };
  const brands = (d.brands ?? []).map((b) => b.brand).filter((b) => typeof b === "string" && !/not.?a.?brand/i.test(b));
  const named = brands.find((b) => b !== "Chromium") ?? brands[0] ?? null;
  const browser = named ? (BRAND_NAME[named] ?? named) : null;
  const p = (d.platform ?? "").trim();
  const os = !p || /^unknown$/i.test(p) ? null : p === "macOS" ? "Mac" : /^chrome ?os$/i.test(p) ? "ChromeOS" : p;
  return { browser, os };
}

function fromUa(ua: string): { browser: string | null; os: string | null } {
  const browser = /EdgA?\/|EdgiOS\/|Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /SamsungBrowser\//.test(ua)
        ? "Samsung Internet"
        : /Firefox\/|FxiOS\//.test(ua)
          ? "Firefox"
          : /CriOS\/|Chrome\//.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua) && /Version\//.test(ua)
              ? "Safari"
              : null;
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /CrOS/.test(ua)
            ? "ChromeOS"
            : /Macintosh|Mac OS X/.test(ua)
              ? "Mac"
              : /Linux/.test(ua)
                ? "Linux"
                : null;
  return { browser, os };
}

/** "Chrome on Android", "Safari on iPhone", or "This browser" when it can't tell. */
export function deviceLabel(ua: string | null | undefined, uaData?: UaData | null): string {
  const a = fromUaData(uaData);
  const b = fromUa(ua ?? "");
  // Client hints first (Chromium only); the user-agent string fills the gaps.
  const browser = a.browser ?? b.browser;
  const os = a.os ?? b.os;
  if (browser && os) return `${browser} on ${os}`;
  return browser ?? os ?? "This browser";
}
