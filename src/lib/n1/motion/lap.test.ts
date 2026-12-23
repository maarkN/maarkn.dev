import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { flatten, LAP, LAP_STEPS, lapKeyframes, lapStart, sample } from "./lap";

const CSS = readFileSync(join(process.cwd(), "src/components/n1/chrome/chrome.module.css"), "utf8");
const block = (selector: string) => CSS.match(new RegExp(`\\n${selector.replace(/[.]/g, "\\.")} \\{([^}]*)\\}`))?.[1] ?? "";

describe("the fast lap", () => {
  it("is drawn by the keyframes that the track gives, in chrome.module.css", () => {
    // On a failure, paste `lapKeyframes()` over the block at the end of chrome.module.css.
    expect(CSS).toContain(lapKeyframes());
  });

  it("runs on the compositor: the dot only animates `transform`, and rests at the start of the track", () => {
    const dot = block(".lapDot");
    expect(dot).toMatch(/animation: lap 4s linear infinite/);
    expect(dot).toContain(`transform: ${lapStart()};`);
    expect(CSS).not.toMatch(/offset-(path|distance)/);
    const frames = lapKeyframes().match(/\{\n\s+([\w-]+):/g)!.map((line) => line.split(":")[0]!.trim().slice(1).trim());
    expect(new Set(frames)).toEqual(new Set(["transform"]));
  });

  it("samples the track at equal distances, from its start back to it", () => {
    const points = sample(flatten(LAP), LAP_STEPS);
    expect(points).toHaveLength(LAP_STEPS + 1);
    expect(points[0]).toEqual([9, 28]);
    expect(points.at(-1)![0]).toBeCloseTo(9, 6);
    expect(points.at(-1)![1]).toBeCloseTo(28, 6);
    const steps = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i]![0], y - points[i]![1]));
    // Chords of equal arcs: equal on the straights, a little shorter in the bends.
    expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(0.2);
  });

  it("reads only the commands it knows", () => {
    expect(() => flatten("M0 0A5 5 0 0 1 10 10")).toThrow(/unsupported/);
  });
});
