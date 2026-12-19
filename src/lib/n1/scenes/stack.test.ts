import { describe, expect, it } from "vitest";
import {
  TUNNEL_FRAME_MS,
  TUNNEL_LINES,
  carTransform,
  carTravel,
  scanPosition,
  stackInView,
  tunnelDraws,
  tunnelLines,
  tunnelOffset,
  tunnelSize,
} from "./stack";

const VH = 900;

describe("the beam over the car", () => {
  it("stands at the place of each area, from the nose to the back", () => {
    expect([0, 1, 2, 3].map(scanPosition)).toEqual([20, 41, 62, 83]);
  });
});

describe("the car crossing the scene", () => {
  it("is still with the section in the middle of the screen", () => {
    expect(carTravel({ top: 50, height: 800 }, VH)).toBe(0);
    expect(carTransform(0)).toBe("none");
  });

  it("comes from the right and leaves to the left, the same at the same place both ways", () => {
    const before = carTravel({ top: 500, height: 800 }, VH);
    const after = carTravel({ top: -400, height: 800 }, VH);
    expect(before).toBeGreaterThan(0);
    expect(after).toBeLessThan(0);
    expect(carTransform(before)).toBe(carTransform(carTravel({ top: 500, height: 800 }, VH)));
    expect(carTransform(1)).toBe("translate3d(15%, 3%, 0) scale(0.92)");
    expect(carTransform(-1)).toBe("translate3d(-15%, -3%, 0) scale(1.08)");
  });

  it("never goes past a screen either way", () => {
    expect(carTravel({ top: 4000, height: 800 }, VH)).toBe(1);
    expect(carTravel({ top: -4000, height: 800 }, VH)).toBe(-1);
  });

  it("only moves near the screen", () => {
    expect(stackInView({ top: 1.21 * VH, height: 800 }, VH)).toBe(false);
    expect(stackInView({ top: VH, height: 800 }, VH)).toBe(true);
    expect(stackInView({ top: -801, height: 800 }, VH)).toBe(false);
  });
});

describe("the wind tunnel", () => {
  it("draws at most 30 frames a second, at 60, 120 and 144 Hz", () => {
    for (const hz of [60, 120, 144]) {
      let last = -Infinity;
      let drawn = 0;
      for (let frame = 0; frame < hz; frame++) {
        const now = (frame * 1000) / hz;
        if (tunnelDraws(now, last)) {
          drawn += 1;
          last = now;
        }
      }
      expect(drawn, `${hz} Hz`).toBeLessThanOrEqual(30);
      expect(drawn, `${hz} Hz`).toBeGreaterThanOrEqual(25);
    }
    expect(1000 / TUNNEL_FRAME_MS).toBeLessThanOrEqual(31.25);
  });

  it("has 1.6 pixels per pixel of the box, at most 1600 × 1200", () => {
    expect(tunnelSize(670, 547)).toEqual({ width: 1072, height: 876 });
    expect(tunnelSize(2000, 1000)).toEqual({ width: 1600, height: 1200 });
    expect(tunnelSize(0, 0)).toEqual({ width: 1, height: 1 });
  });

  it("draws twenty lines, every fifth one orange, each at its own pace", () => {
    const lines = tunnelLines(1000, 800);
    expect(lines).toHaveLength(TUNNEL_LINES);
    expect(lines.filter((line) => line.base.startsWith("#ff")).length).toBe(4);
    expect(lines[0].start).toEqual([0, 800 * 0.17]);
    expect(lines[0].curves[1][4]).toBeCloseTo(1100);
    expect(lines[3].pattern).toEqual([141, 390]);
    expect(tunnelOffset(0, 1000)).toBeCloseTo(-190);
    expect(tunnelOffset(5, 1000)).toBeCloseTo(-(1000 * 0.23 + 330));
  });
});
