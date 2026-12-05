import { describe, expect, it } from "vitest";
import {
  DEPOSIT,
  MORE_CELL,
  MORE_CELLS,
  MORE_DOTS,
  MORE_DOT_SCALE,
  QR_SCATTER,
  SEND,
  iconEntranceDelay,
  moreDotOffset,
  moreTilesDelay,
} from "@/components/motion/action-motion";

describe("Home money action motion", () => {
  it("staggers the four icons 60-80 ms apart and finishes the cascade inside 500 ms", () => {
    for (const i of [1, 2, 3]) {
      const gap = iconEntranceDelay(i) - iconEntranceDelay(i - 1);
      expect(gap).toBeGreaterThanOrEqual(0.06);
      expect(gap).toBeLessThanOrEqual(0.08);
    }
    expect(iconEntranceDelay(3)).toBeLessThan(0.5);
  });

  it("Deposit: the arrow starts outside the orb and the idle nudge is rare and small", () => {
    // Orb lg is 58 px and the glyph 26 px: the arrow (40..144) must start above the orb's top edge.
    const unitPx = 26 / 256;
    const glyphTop = (58 - 26) / 2;
    expect(glyphTop + (40 + DEPOSIT.dropFrom) * unitPx).toBeLessThan(0);
    expect(DEPOSIT.idleEvery).toBeGreaterThanOrEqual(5);
    expect(DEPOSIT.idleDip * unitPx).toBeLessThanOrEqual(3);
  });

  it("Receive: every QR part has its own scatter start", () => {
    expect(QR_SCATTER).toHaveLength(8);
    expect(new Set(QR_SCATTER.map((s) => s.join())).size).toBe(8);
  });

  it("Send: the plane leaves past the orb edge", () => {
    // From the glyph centre, the orb edge is 29 px away; 300 units diagonally is ~43 px.
    expect(Math.hypot(SEND.exit, SEND.exit) * (26 / 256)).toBeGreaterThan(29 + 13);
  });

  it("More: three dots in a row fold into the 2x2 grid", () => {
    expect(MORE_CELLS).toHaveLength(4);
    expect(MORE_DOTS).toHaveLength(3);
    // Dots sit on one row, evenly spaced, and centred on the 256 grid.
    expect(new Set(MORE_DOTS.map(([, y]) => y))).toEqual(new Set([128]));
    expect(MORE_DOTS[1][0] - MORE_DOTS[0][0]).toBe(MORE_DOTS[2][0] - MORE_DOTS[1][0]);
    expect(MORE_DOTS[1][0]).toBe(128);
    MORE_DOTS.forEach(([dx, dy], i) => {
      const off = moreDotOffset(i);
      const [cx, cy] = MORE_CELLS[i] ?? [0, 0];
      expect([cx + off.x, cy + off.y]).toEqual([dx, dy]);
    });
    // Dots are smaller than the squares they fold into.
    expect(MORE_DOT_SCALE).toBeGreaterThan(0);
    expect(MORE_DOT_SCALE).toBeLessThan(1);
    // Grid squares don't touch.
    expect(MORE_CELLS[1][0] - MORE_CELLS[0][0]).toBeGreaterThan(MORE_CELL.size);
  });

  it("/more: later sections' tiles start later", () => {
    expect(moreTilesDelay(1)).toBeGreaterThan(moreTilesDelay(0));
    expect(moreTilesDelay(3)).toBeLessThan(0.5);
  });
});
