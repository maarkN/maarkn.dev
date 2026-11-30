import { describe, expect, it } from "vitest";
import {
  bezier,
  chase,
  decode,
  easeInOut,
  flight,
  follow,
  guide,
  lead,
  stationAt,
  target,
  tooSlow,
  type Rect,
  type Shown,
  type Station,
  type Target,
} from "./choreography";

const rect = (x: number, y = 100, size = 300): Rect => ({ x, y, width: size, height: size });

describe("the curves", () => {
  it("start at 0, end at 1 and never go back", () => {
    for (const curve of [bezier(0.2, 0.8, 0.2, 1), easeInOut]) {
      expect(curve(0)).toBe(0);
      expect(curve(1)).toBe(1);
      let last = 0;
      for (let t = 0.05; t < 1; t += 0.05) {
        expect(curve(t)).toBeGreaterThanOrEqual(last);
        last = curve(t);
      }
    }
    expect(easeInOut(0.5)).toBeCloseTo(0.5, 3);
  });
});

/* A page of 900px read at 360px from the top, with the form changing over the 450px before. */
const LINE = 360;
const SPAN = 450;
const stations = (scroll: number): Station[] =>
  [
    ["lens", 0],
    ["globe", 900],
    ["helix", 1800],
    ["chaos", 2700],
    ["grid", 3150],
    ["ribbon", 3600],
  ].map(([form, top]) => ({ form: form as Station["form"], top: (top as number) - scroll }));

describe("which form the sections ask for", () => {
  it("is the station whose top passed the line, whole while the next is still far", () => {
    expect(stationAt(stations(0), LINE, SPAN)).toEqual({ here: 0, next: 1, mix: 0 });
    expect(stationAt(stations(900), LINE, SPAN)).toEqual({ here: 1, next: 2, mix: 0 });
  });

  it("blends into the next one as it comes, and is the next one when it reaches the line", () => {
    const half = stationAt(stations(900 + 900 - LINE - SPAN / 2), LINE, SPAN);
    expect(half.here).toBe(1);
    expect(half.mix).toBeCloseTo(0.5, 2);
    expect(stationAt(stations(1800 - LINE), LINE, SPAN)).toEqual({ here: 2, next: 3, mix: 0 });
  });

  it("plays backwards when the visitor scrolls back", () => {
    const down = stationAt(stations(1600), LINE, SPAN);
    const up = stationAt(stations(1600), LINE, SPAN);
    expect(up).toEqual(down);
    expect(stationAt(stations(100), LINE, SPAN).here).toBe(0);
  });

  it("lands on the station a jump reaches", () => {
    expect(stationAt(stations(3600), LINE, SPAN)).toEqual({ here: 5, next: 5, mix: 0 });
    expect(stationAt(stations(3200), LINE, SPAN).here).toBe(4);
  });

  it("turns the chaos into the grid inside the same section", () => {
    const t = target(stations(2600), LINE, SPAN, () => rect(0));
    expect([t.from, t.to]).toEqual(["chaos", "grid"]);
    expect(t.mix).toBeGreaterThan(0);
    expect(t.mix).toBeLessThan(1);
  });

  it("moves the place from one marker to the other with the form", () => {
    const places = [rect(800), rect(900), rect(100)];
    const t = target(stations(900 + 900 - LINE - SPAN / 2), LINE, SPAN, (i) => places[i]!);
    expect(t.rect.x).toBeGreaterThan(100);
    expect(t.rect.x).toBeLessThan(900);
    expect(target(stations(0), LINE, SPAN, (i) => places[i]!).rect).toEqual(places[0]);
  });

  it("catches up with the place smoothly, and lands at once the first time", () => {
    expect(chase(null, rect(500), 1 / 60)).toEqual(rect(500));
    const next = chase(rect(0), rect(500), 1 / 60);
    expect(next.x).toBeGreaterThan(0);
    expect(next.x).toBeLessThan(500);
  });
});

/** Frames of `follow` until the target is shown, or `limit` frames. */
function run(shown: Shown, wanted: Target, limit = 400) {
  let state = shown;
  let holds = 0;
  for (let i = 0; i < limit; i++) {
    const step = follow(state, wanted, 1 / 60);
    if (step.hold) holds++;
    state = step.shown;
    if (state.a === wanted.from && state.b === wanted.to && Math.abs(state.mix - wanted.mix) < 1e-3) return { state, frames: i + 1, holds };
  }
  return { state, frames: Infinity, holds };
}
const want = (from: Target["from"], to: Target["to"], mix: number): Target => ({ from, to, mix, rect: rect(0) });

describe("what the projection shows", () => {
  it("follows the scroll along the same pair", () => {
    const step = follow({ a: "globe", b: "helix", mix: 0.2 }, want("globe", "helix", 0.6), 1 / 60);
    expect(step.shown.mix).toBeGreaterThan(0.2);
    expect(step.shown.mix).toBeLessThan(0.6);
  });

  it("takes the next pair without a jump when a form is whole, forwards and back", () => {
    expect(follow({ a: "globe", b: "helix", mix: 1 }, want("helix", "screens", 0.1), 1 / 60).shown).toEqual({ a: "helix", b: "screens", mix: 0 });
    expect(follow({ a: "helix", b: "screens", mix: 0 }, want("globe", "helix", 0.9), 1 / 60).shown).toEqual({ a: "globe", b: "helix", mix: 1 });
  });

  it("reaches a far section after a jump, through the form it was showing", () => {
    const { state, frames, holds } = run({ a: "chaos", b: "grid", mix: 1 }, want("orbits", "knot", 0));
    expect(state).toEqual({ a: "orbits", b: "knot", mix: 0 });
    expect(frames).toBeLessThan(90);
    expect(holds).toBe(0);
  });

  it("does not get stuck between a whole form and the one a jump asks for", () => {
    const { frames } = run({ a: "grid", b: "orbits", mix: 0 }, want("orbits", "knot", 0));
    expect(frames).toBeLessThan(90);
  });

  it("holds what is on the screen when a jump comes half way through a blend", () => {
    const first = follow({ a: "globe", b: "helix", mix: 0.5 }, want("knot", "at", 0), 1 / 60);
    expect(first).toEqual({ shown: { a: "held", b: "knot", mix: 0 }, hold: true });
    const { state, holds } = run(first.shown, want("knot", "at", 0));
    expect(state).toEqual({ a: "knot", b: "at", mix: 0 });
    expect(holds).toBe(0);
  });

  it("finishes a blend that already leads there", () => {
    const { state, holds } = run({ a: "globe", b: "helix", mix: 0.5 }, want("helix", "screens", 0.2));
    expect(state).toEqual({ a: "helix", b: "screens", mix: 0.2 });
    expect(holds).toBe(0);
  });
});

describe("the guide line", () => {
  const edge = { left: 1000, right: 1200, y: 300 };

  it("goes shallow, turns, and rises at 45° to the tag's edge", () => {
    const [start, elbow, end] = guide({ x: 900, y: 500 }, edge);
    expect(start).toEqual({ x: 900, y: 500 });
    expect(end!.y).toBe(300);
    expect(end!.x).toBeGreaterThanOrEqual(1000);
    expect(end!.x).toBeLessThanOrEqual(1200);
    expect(Math.abs(end!.x - elbow!.x)).toBeCloseTo(Math.abs(end!.y - elbow!.y), 6);
    const slope = Math.abs(elbow!.y - start!.y) / Math.abs(elbow!.x - start!.x);
    expect(slope).toBeLessThan(0.3);
  });

  it("mirrors when the tag is on the other side", () => {
    const [, elbow, end] = guide({ x: 1300, y: 500 }, edge);
    expect(elbow!.x).toBeLessThan(1300);
    expect(end!.x).toBeLessThan(elbow!.x);
  });

  it("lands on the tag even when the rise is longer than the way across", () => {
    const [, , end] = guide({ x: 1050, y: 900 }, edge);
    expect(end!.x).toBeGreaterThanOrEqual(1000);
    expect(end!.x).toBeLessThanOrEqual(1200);
  });

  it("leads to a figure at 45°, then straight", () => {
    expect(lead({ x: 0, y: 0 }, { x: 100, y: 40 })).toEqual([{ x: 0, y: 0 }, { x: 40, y: 40 }, { x: 100, y: 40 }]);
    expect(lead({ x: 0, y: 0 }, { x: 10, y: 40 })).toEqual([{ x: 0, y: 0 }, { x: 10, y: 40 }]);
  });
});

describe("the flight of a tag", () => {
  const from = { x: 1000, y: 300, width: 280, height: 88 };
  const to = { x: 40, y: 300, width: 170, height: 42 };

  it("starts where the tag is and ends on its place in the rail, at its size", () => {
    expect(flight(from, to, 0)).toEqual({ dx: 0, dy: 0, scale: 1 });
    const end = flight(from, to, 1);
    expect(end.dx).toBeCloseTo(to.x + to.width / 2 - (from.x + from.width / 2), 6);
    expect(end.dy).toBeCloseTo(to.y + to.height / 2 - (from.y + from.height / 2), 6);
    expect(end.scale).toBeCloseTo(42 / 88, 6);
  });

  it("flies in an arc, above the straight line", () => {
    expect(flight(from, to, 0.5).dy).toBeLessThan(0);
  });

  it("never rises behind the top of the site", () => {
    const high = { ...from, y: 110 };
    for (let t = 0; t <= 1; t += 0.1) {
      const { dy, scale } = flight(high, { ...to, y: 120 }, t, 98);
      const top = high.y + high.height / 2 + dy - (high.height * scale) / 2;
      expect(top).toBeGreaterThanOrEqual(98);
    }
  });
});

describe("the text that decodes", () => {
  it("keeps the length and the spaces, and ends as the text", () => {
    const text = "O que resolvo";
    for (const t of [0, 0.3, 0.7]) {
      const shown = decode(text, t, 3);
      expect(shown).toHaveLength(text.length);
      expect([...shown].filter((c) => c === " ")).toHaveLength(2);
    }
    expect(decode(text, 1, 9)).toBe(text);
    expect(decode(text, 0.5, 9).startsWith("O que ")).toBe(true);
  });
});

describe("whether the device keeps up", () => {
  it("waits for enough frames, then judges by the median gap", () => {
    expect(tooSlow(Array(10).fill(200))).toBe(false);
    expect(tooSlow(Array(40).fill(17))).toBe(false);
    expect(tooSlow([...Array(30).fill(80), ...Array(10).fill(16)])).toBe(true);
    expect(tooSlow([...Array(30).fill(16), ...Array(10).fill(300)])).toBe(false);
  });
});
