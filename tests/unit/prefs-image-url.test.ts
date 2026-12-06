import { describe, expect, it } from "vitest";
import { isSafeImageUrl } from "@/lib/prefs";

describe("card NFT image URL", () => {
  it("accepts Helius's DAS image CDN over https", () => {
    expect(isSafeImageUrl("https://cdn.helius-rpc.com/cdn-cgi/image//https://arweave.net/abc")).toBe(true);
  });

  it("refuses any other host, even https", () => {
    expect(isSafeImageUrl("https://tracker.example.com/pixel.png")).toBe(false);
    expect(isSafeImageUrl("https://cdn.helius-rpc.com.evil.test/x.png")).toBe(false);
    expect(isSafeImageUrl("https://evilcdn.helius-rpc.com/x.png")).toBe(false);
  });

  it("refuses http, ports, credentials, junk and huge strings", () => {
    expect(isSafeImageUrl("http://cdn.helius-rpc.com/x.png")).toBe(false);
    expect(isSafeImageUrl("https://cdn.helius-rpc.com:8443/x.png")).toBe(false);
    expect(isSafeImageUrl("https://u:p@cdn.helius-rpc.com/x.png")).toBe(false);
    expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeImageUrl("not a url")).toBe(false);
    expect(isSafeImageUrl(null)).toBe(false);
    expect(isSafeImageUrl(`https://cdn.helius-rpc.com/${"a".repeat(2100)}`)).toBe(false);
  });
});
