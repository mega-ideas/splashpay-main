import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { APP_ICONS, appIconSpec, dropScale } from "@/lib/app-icon";

describe("app icons", () => {
  it("serves only the listed files", () => {
    expect(appIconSpec("apple-180.png")).toEqual({ size: 180, maskable: false });
    expect(appIconSpec("maskable-512.png")).toEqual({ size: 512, maskable: true });
    expect(appIconSpec("icon-1024.png")).toBeNull();
    expect(appIconSpec("constructor")).toBeNull();
    expect(appIconSpec("__proto__")).toBeNull();
  });

  it("keeps the drop inside the 80% safe zone on maskable icons", () => {
    for (const spec of Object.values(APP_ICONS)) {
      const scale = dropScale(spec);
      expect(scale).toBeGreaterThan(0);
      if (spec.maskable) expect(scale).toBeLessThanOrEqual(0.8 * 0.6);
    }
  });
});

describe("web manifest", () => {
  const m = manifest();

  it("opens Splashz full screen from the home screen", () => {
    expect(m.name).toBe("Splashz");
    expect(m.short_name).toBe("Splashz");
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/");
    expect(m.description).toContain("Splashz never holds your money");
  });

  it("points every icon at a file the icon route serves", () => {
    const icons = m.icons ?? [];
    expect(icons.length).toBeGreaterThanOrEqual(3);
    for (const icon of icons) {
      const name = icon.src.replace(/^\/icons\//, "");
      const spec = appIconSpec(name);
      expect(spec, icon.src).not.toBeNull();
      expect(icon.sizes).toBe(`${spec!.size}x${spec!.size}`);
      expect(icon.purpose === "maskable").toBe(spec!.maskable);
    }
    expect(icons.some((i) => i.sizes === "192x192")).toBe(true);
    expect(icons.some((i) => i.sizes === "512x512" && i.purpose !== "maskable")).toBe(true);
  });
});
