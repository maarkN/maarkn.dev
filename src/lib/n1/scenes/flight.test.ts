import { describe, expect, it } from "vitest";
import {
  DIVE,
  IRIS_OPEN,
  SCENES,
  TO_CABIN,
  TO_INTERCOM,
  flightFrame,
  flightInView,
  flightProgress,
  flightShot,
  flightStep,
  flightTransforms,
  flightTravel,
  kickerLift,
  stepScene,
} from "./flight";

/** The section at 1440×900: a frame of one screen, pinned for 3.2 screens (0.8 a scene). */
const VH = 900;
const PIN = 3.2 * VH;
const at = (scrolled: number) => flightTravel({ top: -scrolled }, PIN);
const scale = (transform: string) => Number(transform.match(/scale\(([\d.]+)\)/)?.[1] ?? 1);

describe("the travel through the pinned flight", () => {
  it("goes from 0 when the frame pins to the number of scenes when it lets go", () => {
    expect(flightTravel({ top: VH }, PIN)).toBe(0);
    expect(flightTravel({ top: 0 }, PIN)).toBe(0);
    expect(at(PIN / 4)).toBeCloseTo(1);
    expect(at(PIN / 2)).toBeCloseTo(2);
    expect(at(PIN)).toBe(SCENES);
    expect(at(2 * PIN)).toBe(SCENES);
  });

  it("starts where a frame taller than the screen pins, by its bottom", () => {
    expect(flightTravel({ top: -100 }, PIN, -100)).toBe(0);
    expect(flightTravel({ top: -100 - PIN / 4 }, PIN, -100)).toBeCloseTo(1);
  });

  it("never divides by an empty pin", () => {
    expect(flightTravel({ top: -10 }, 0)).toBe(SCENES);
    expect(flightTravel({ top: 10 }, 0)).toBe(0);
  });

  it("only paints near the screen", () => {
    const height = VH + PIN;
    expect(flightInView({ top: 1.3 * VH, height }, VH)).toBe(false);
    expect(flightInView({ top: VH, height }, VH)).toBe(true);
    expect(flightInView({ top: -height + 0.1 * VH, height }, VH)).toBe(true);
    expect(flightInView({ top: -height - 0.3 * VH, height }, VH)).toBe(false);
  });
});

describe("the four scenes by the scroll", () => {
  it("shows each scene through its quarter of the pin, Resilience at the end", () => {
    expect([0, 0.5, 0.99, 1, 1.5, 2, 2.7, 3, 3.6, 4].map(flightStep)).toEqual([0, 0, 0, 1, 1, 2, 2, 3, 3, 3]);
    expect(flightStep(-1)).toBe(0);
  });

  it("fills the line of each scene (D36): the passed full, the current as far as the scroll, the next empty", () => {
    expect(flightProgress(0)).toEqual([0, 0, 0, 0]);
    expect(flightProgress(0.25)).toEqual([0.25, 0, 0, 0]);
    expect(flightProgress(2.5)).toEqual([1, 1, 0.5, 0]);
    expect(flightProgress(4)).toEqual([1, 1, 1, 1]);
    // The current scene's line is the one that is filling.
    for (const travel of [0.2, 1.4, 2.9, 3.3]) {
      const lines = flightProgress(travel);
      const step = flightStep(travel);
      expect(lines.slice(0, step).every((line) => line === 1)).toBe(true);
      expect(lines[step]).toBeGreaterThan(0);
      expect(lines.slice(step + 1).every((line) => line === 0)).toBe(true);
    }
  });

  it("paints the same frame at the same place, scrolling down or up", () => {
    const places = Array.from({ length: 33 }, (_, i) => (i * PIN) / 32);
    const down = places.map((y) => flightTransforms(flightShot(at(y))));
    const up = [...places].reverse().map((y) => flightTransforms(flightShot(at(y)))).reverse();
    expect(up).toEqual(down);
  });

  it("changes the panel in the middle of each change of picture, with both pictures on the screen", () => {
    for (const [from, to] of [DIVE, TO_INTERCOM, TO_CABIN]) {
      expect(from).toBeLessThan(Math.round(to));
      expect(to).toBeGreaterThan(Math.round(to));
    }
    expect((TO_INTERCOM[0] + TO_INTERCOM[1]) / 2).toBeCloseTo(2);
    expect((TO_CABIN[0] + TO_CABIN[1]) / 2).toBeCloseTo(3);
    expect((1 - DIVE[0]) / (DIVE[1] - DIVE[0])).toBeCloseTo(0.6);
    // When the panel changes, the picture before is still there and the next one well in.
    const toAgents = flightShot(1);
    expect(toAgents.cockpit).toBe(1);
    expect(toAgents.dive.irisOpacity).toBe(1);
    expect(toAgents.dive.iris).toBeLessThan(Math.hypot(1, 1.04));
    const toLeadership = flightShot(2);
    expect(toLeadership.deck.opacity).toBeGreaterThan(0.25);
    expect(toLeadership.intercom.opacity).toBeGreaterThan(0.75);
    expect(toLeadership.intercom.opacity).toBeLessThan(1);
    const toResilience = flightShot(3);
    expect(toResilience.intercom.opacity).toBeGreaterThan(0.4);
    expect(toResilience.cabin.opacity).toBeGreaterThan(0.8);
    expect(toResilience.cabin.opacity).toBeLessThan(1);
  });

  it("starts on the F1 cockpit, with the flight deck still closed", () => {
    const shot = flightShot(0);
    expect(shot.cockpit).toBe(1);
    expect(shot.dive.irisOpacity).toBe(0);
    expect(shot.deck.opacity).toBe(1);
    expect(shot.intercom.opacity).toBe(0);
    expect(shot.cabin.opacity).toBe(0);
  });

  it("holds Agents on the open flight deck, with the sun and the level horizon", () => {
    const shot = flightShot(1.4);
    expect(shot.dive.sweep).toBe(1);
    expect(shot.dive.iris).toBeGreaterThanOrEqual(Math.hypot(1, 1.04));
    expect(shot.cockpit).toBe(0);
    expect(shot.deck).toEqual({ x: 0, scale: 1, opacity: 1 });
    expect(shot.horizon.opacity).toBe(0.8);
    expect(shot.intercom.opacity).toBe(0);
    expect(flightTransforms(shot).turn).toBe("none");
  });

  it("turns from the deck to the intercom, which slides in from the right as the deck goes dark", () => {
    const xs = [1.7, 1.9, 2.1, 2.3].map((travel) => flightShot(travel));
    for (let i = 1; i < xs.length; i++) {
      expect(xs[i].deck.x).toBeLessThan(xs[i - 1].deck.x);
      expect(xs[i].deck.opacity).toBeLessThan(xs[i - 1].deck.opacity);
      expect(xs[i].intercom.x).toBeLessThan(xs[i - 1].intercom.x);
      expect(xs[i].intercom.opacity).toBeGreaterThanOrEqual(xs[i - 1].intercom.opacity);
      expect(xs[i].horizon.x).toBe(xs[i].deck.x);
    }
    expect(xs[0].intercom.x).toBeGreaterThan(15);
    const held = flightShot(2.4);
    expect(held.deck.opacity).toBe(0);
    expect(held.horizon.opacity).toBe(0);
    expect(held.intercom).toEqual({ x: 0, scale: 1, opacity: 1 });
    expect(flightTransforms(held).intercom).toBe("none");
  });

  it("moves the intercom aside while the cabin opens behind it, first, with no dark between", () => {
    for (const travel of [2.7, 2.9, 3.1, 3.3]) {
      const { intercom, cabin } = flightShot(travel);
      // The cabin is under the intercom: it is in before the intercom leaves.
      expect(cabin.opacity).toBeGreaterThanOrEqual(1 - intercom.opacity - 1e-9);
      // A zoomed cover picture moved across never shows its edge.
      expect(Math.abs(cabin.x)).toBeLessThanOrEqual(((cabin.scale - 1) / 2) * 100 + 1e-9);
    }
    const last = flightShot(4);
    expect(last.cabin).toEqual({ x: 0, scale: 1, opacity: 1 });
    expect(last.intercom.opacity).toBe(0);
    expect(flightTransforms(last).cabin).toBe("none");
  });

  it("never paints past the end of the pin", () => {
    expect(flightShot(9)).toEqual(flightShot(SCENES));
    expect(flightShot(-2)).toEqual(flightShot(0));
  });
});

describe("the dive into the cockpit", () => {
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
    for (const travel of [0.7, 0.9, 1.1, 1.35]) {
      const shot = flightShot(travel);
      const { iris, deck } = flightTransforms(shot);
      expect(scale(iris) * scale(deck)).toBeCloseTo(shot.dive.deck, 3);
    }
  });
});

describe("the controls", () => {
  it("are four scenes, and the arrows go round", () => {
    expect(SCENES).toBe(4);
    expect(stepScene(3, 1)).toBe(0);
    expect(stepScene(0, -1)).toBe(3);
    expect(stepScene(1, 1)).toBe(2);
  });

  it("move the kicker onto the panel shown, centred in the tallest", () => {
    expect(kickerLift(500, 400)).toBe(50);
    expect(kickerLift(500, 500)).toBe(0);
    expect(kickerLift(400, 500)).toBe(0);
  });
});
