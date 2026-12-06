import { describe, expect, it } from "vitest";
import { androidBrowserIntent, detectInAppBrowser } from "@/lib/in-app-browser";

const UA = {
  iosSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iosChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  androidChrome:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  iosInstagram:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone15,4; iOS 18_1; en_MY; en; scale=3.00; 1179x2556; 653958024)",
  iosFacebook:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/489.0.0.38.107;FBBV/668032364;FBDV/iPhone15,4;FBMD/iPhone;FBSN/iOS;FBSV/18.1;FBSS/3;FBCR/;FBID/phone;FBLC/en_US;FBOP/80]",
  androidTikTok:
    "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.81 Mobile Safari/537.36 trill_370104 BytedanceWebview/d8a21c6",
  androidWebView:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.81 Mobile Safari/537.36",
  desktop: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

describe("detectInAppBrowser", () => {
  it("leaves real browsers alone", () => {
    for (const ua of [UA.iosSafari, UA.iosChrome, UA.androidChrome, UA.desktop]) expect(detectInAppBrowser(ua), ua).toBeNull();
    expect(detectInAppBrowser("")).toBeNull();
    expect(detectInAppBrowser(null)).toBeNull();
  });

  it("finds social apps' built-in browsers, with the platform", () => {
    expect(detectInAppBrowser(UA.iosInstagram)).toEqual({ platform: "ios" });
    expect(detectInAppBrowser(UA.iosFacebook)).toEqual({ platform: "ios" });
    expect(detectInAppBrowser(UA.androidTikTok)).toEqual({ platform: "android" });
  });

  it("finds a plain Android WebView by its wv marker", () => {
    expect(detectInAppBrowser(UA.androidWebView)).toEqual({ platform: "android" });
  });
});

describe("androidBrowserIntent", () => {
  it("opens the same https page in the default browser", () => {
    const i = androidBrowserIntent("https://splashz.app/m/kopi-corner/t/7?x=1")!;
    expect(i.startsWith("intent://splashz.app/m/kopi-corner/t/7?x=1#Intent;scheme=https;")).toBe(true);
    expect(i).toContain(`S.browser_fallback_url=${encodeURIComponent("https://splashz.app/m/kopi-corner/t/7?x=1")}`);
    expect(i.endsWith(";end")).toBe(true);
  });

  it("refuses anything that isn't https", () => {
    expect(androidBrowserIntent("http://splashz.app/")).toBeNull();
    expect(androidBrowserIntent("javascript:alert(1)")).toBeNull();
    expect(androidBrowserIntent("not a url")).toBeNull();
  });
});
