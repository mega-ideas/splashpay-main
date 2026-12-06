import { describe, expect, it } from "vitest";
import { deviceLabel } from "@/components/security/device-label";

const UA = {
  androidChrome: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  iphoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iphoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  windowsEdge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  macFirefox: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.1; rv:133.0) Gecko/20100101 Firefox/133.0",
  samsung: "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
};

describe("device label", () => {
  it("reads the browser and OS from the user agent", () => {
    expect(deviceLabel(UA.androidChrome)).toBe("Chrome on Android");
    expect(deviceLabel(UA.iphoneSafari)).toBe("Safari on iPhone");
    expect(deviceLabel(UA.iphoneChrome)).toBe("Chrome on iPhone");
    expect(deviceLabel(UA.windowsEdge)).toBe("Edge on Windows");
    expect(deviceLabel(UA.macFirefox)).toBe("Firefox on Mac");
    expect(deviceLabel(UA.samsung)).toBe("Samsung Internet on Android");
  });

  it("prefers client hints when the browser gives them", () => {
    const data = { brands: [{ brand: "Not_A Brand" }, { brand: "Chromium" }, { brand: "Google Chrome" }], platform: "macOS", mobile: false };
    expect(deviceLabel(UA.androidChrome, data)).toBe("Chrome on Mac");
    expect(deviceLabel("", { brands: [{ brand: "Chromium" }], platform: "Linux" })).toBe("Chromium on Linux");
    expect(deviceLabel("", { brands: [{ brand: "Microsoft Edge" }], platform: "Windows" })).toBe("Edge on Windows");
  });

  it("falls back to the user agent for whatever the hints leave out", () => {
    expect(deviceLabel(UA.androidChrome, { brands: [], platform: "" })).toBe("Chrome on Android");
  });

  it("says 'This browser' when it can't tell, and never invents a device", () => {
    expect(deviceLabel("")).toBe("This browser");
    expect(deviceLabel(null)).toBe("This browser");
    expect(deviceLabel("curl/8.0")).toBe("This browser");
    expect(deviceLabel("Mozilla/5.0 (Windows NT 10.0)")).toBe("Windows");
  });
});
