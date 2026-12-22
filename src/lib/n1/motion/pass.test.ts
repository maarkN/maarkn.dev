import { describe, expect, it } from "vitest";
import { garagePass } from "../phone/motion";
import { flightProgress, flightTravel, SCENES } from "../scenes/flight";
import { passBack, passLines } from "./pass";

describe("the line of a pass (D36)", () => {
  it("fills the passed steps, the current one as far as the scroll, and leaves the next ones empty", () => {
    expect(passLines(0, 3)).toEqual([0, 0, 0]);
    expect(passLines(0.4, 3)).toEqual([0.4, 0, 0]);
    expect(passLines(1.25, 3)).toEqual([1, 0.25, 0]);
    expect(passLines(2.5, 4)).toEqual([1, 1, 0.5, 0]);
    expect(passLines(3, 3)).toEqual([1, 1, 1]);
    expect(passLines(-2, 3)).toEqual([0, 0, 0]);
    expect(passLines(9, 4)).toEqual([1, 1, 1, 1]);
    expect(passLines(1, 0)).toEqual([]);
  });

  it("gives the same line for the same place, from either side", () => {
    const places = Array.from({ length: 41 }, (_, i) => (i * 3) / 40);
    const down = places.map((p) => passLines(p, 3));
    const up = [...places].reverse().map((p) => passLines(p, 3)).reverse();
    expect(up).toEqual(down);
  });

  it("is the line of both the garage and How I work", () => {
    // The garage: 12 svh of lead, then 80 svh per app; halfway through the second app's step.
    const length = 252;
    const garage = garagePass(12 + 80 + 40, length, 3);
    expect(passLines(garage.progress, 3)).toEqual([1, 0.5, 0]);
    // How I work: four equal parts of the pin; halfway through the third.
    const travel = flightTravel({ top: -500 }, 800);
    expect(flightProgress(travel)).toEqual(passLines(travel, SCENES));
    expect(flightProgress(travel)).toEqual([1, 1, 0.5, 0]);
  });

  it("gives back, once the visitor took over, the scroll spent in the track (D37)", () => {
    // In the middle of the pin: the frame stays where it is, the page goes back by as much.
    expect(passBack(1134.4, 2268)).toBe(1134);
    // Before the pin starts: nothing was spent.
    expect(passBack(-300, 2268)).toBe(0);
    expect(passBack(0, 2268)).toBe(0);
    // Past the pin: the whole track.
    expect(passBack(2268, 2268)).toBe(2268);
    expect(passBack(4000, 2268)).toBe(2268);
    expect(passBack(50, -10)).toBe(0);
  });
});
