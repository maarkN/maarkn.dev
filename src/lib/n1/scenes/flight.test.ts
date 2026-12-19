import { describe, expect, it } from "vitest";
import {
  AUTO_SWITCH,
  IRIS_OPEN,
  SCENES,
  flightFrame,
  flightInView,
  flightPhase,
  flightSweep,
  flightTransforms,
  kickerLift,
  scrolledScene,
  stepScene,
} from "./flight";

/** The section at 1440×900: 178 svh, a frame of one screen, so a pin of 0.78 of a screen. */
const VH = 900;
const PIN = 0.78 * VH;
const at = (scrolled: number) => flightSweep({ top: -scrolled }, PIN, VH);

describe("the dive through the flight", () => {
  it("starts a tenth of a screen before the section reaches the top and ends with the pin", () => {
    expect(flightSweep({ top: 0.1 * VH }, PIN, VH)).toBe(0);
    expect(flightSweep({ top: VH }, PIN, VH)).toBe(0);
    expect(at(PIN - 0.1 * VH)).toBe(1);
    expect(at(2 * VH)).toBe(1);
    expect(at(PIN / 2 - 0.1 * VH)).toBeCloseTo(0.5);
  });

  it("stretches a short pin to 0.43 of a screen, as the prototype", () => {
    expect(flightSweep({ top: -0.33 * VH }, 10, VH)).toBe(1);
    expect(flightSweep({ top: -0.33 * VH }, 0, VH)).toBe(1);
  });

  it("paints the same frame at the same place, scrolling down or up", () => {
    const down = [0, 120, 300, 480, 640].map((y) => flightFrame(at(y)));
    const up = [640, 480, 300, 120, 0].map((y) => flightFrame(at(y))).reverse();
    expect(up).toEqual(down);
  });

  it("dives into the cockpit while the flight deck opens from the centre", () => {
    const first = flightFrame(0);
    expect(first.cockpitScale).toBe(1);
    expect(first.irisOpacity).toBe(0);
    expect(first.sun).toBe(0);
    expect(first.horizonAngle).toBe(-36);
    const last = flightFrame(1);
    expect(last.cockpitScale).toBeCloseTo(2.4);
    expect(last.cockpitY).toBe(6);
    expect(last.irisOpacity).toBe(1);
    expect(last.deck).toBe(1);
    expect(last.sun).toBe(0.75);
    expect(last.horizon).toBe(0.8);
    expect(last.horizonAngle).toBe(-0);
    expect(last.rim).toBe(0);
    // The ellipse of the screen, scaled by the iris, covers the corners (it is centred at 48%).
    expect(last.iris).toBeGreaterThanOrEqual(Math.hypot(1, 1.04));
    expect(IRIS_OPEN).toBeGreaterThanOrEqual(Math.hypot(1, 1.04));
  });

  it("opens the iris as the prototype's clip, 79% of the screen at the end, zoomed with the deck", () => {
    for (const s of [0.2, 0.5, 0.8]) expect(flightFrame(s).iris).toBeCloseTo(2 * 0.79 * s ** 1.15 * (1 + 0.28 * (1 - s)));
    expect(flightFrame(1).iris).toBeCloseTo(1.58);
  });

  it("keeps the flight deck the same size on screen while the iris scales", () => {
    for (const s of [0.05, 0.3, 0.6, 1]) {
      const frame = flightFrame(s);
      const { iris, deck } = flightTransforms(frame);
      const scale = (t: string) => Number(t.match(/scale\(([\d.]+)\)/)![1]);
      expect(scale(iris) * scale(deck)).toBeCloseTo(frame.deck, 3);
    }
  });

  it("only paints near the screen", () => {
    expect(flightInView({ top: 1.3 * VH, height: 1.78 * VH }, VH)).toBe(false);
    expect(flightInView({ top: VH, height: 1.78 * VH }, VH)).toBe(true);
    expect(flightInView({ top: -1.9 * VH, height: 1.78 * VH }, VH)).toBe(true);
    expect(flightInView({ top: -2.1 * VH, height: 1.78 * VH }, VH)).toBe(false);
  });
});

describe("the scenes", () => {
  it("are four, and the arrows go round", () => {
    expect(SCENES).toBe(4);
    expect(stepScene(3, 1)).toBe(0);
    expect(stepScene(0, -1)).toBe(3);
    expect(stepScene(1, 1)).toBe(2);
  });

  it("follow the scroll from process to agents and back", () => {
    expect(flightPhase(AUTO_SWITCH)).toBe(0);
    expect(flightPhase(AUTO_SWITCH + 0.01)).toBe(1);
    const free = { manual: false, reduced: false };
    expect(scrolledScene({ index: 0, sweep: 0.9, ...free })).toBe(1);
    expect(scrolledScene({ index: 1, sweep: 0.9, ...free })).toBeNull();
    expect(scrolledScene({ index: 1, sweep: 0.2, ...free })).toBe(0);
    expect(scrolledScene({ index: 0, sweep: 0.2, ...free })).toBeNull();
  });

  it("stop following the scroll once the visitor chose one, and with reduced motion", () => {
    expect(scrolledScene({ index: 0, sweep: 0.9, manual: true, reduced: false })).toBeNull();
    expect(scrolledScene({ index: 1, sweep: 0.1, manual: true, reduced: false })).toBeNull();
    expect(scrolledScene({ index: 0, sweep: 0.9, manual: false, reduced: true })).toBeNull();
    expect(scrolledScene({ index: 2, sweep: 0.1, manual: false, reduced: false })).toBeNull();
  });

  it("move the kicker onto the panel shown, centred in the tallest", () => {
    expect(kickerLift(500, 400)).toBe(50);
    expect(kickerLift(500, 500)).toBe(0);
    expect(kickerLift(400, 500)).toBe(0);
  });
});
