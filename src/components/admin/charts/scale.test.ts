import { describe, expect, it } from "vitest";
import { litTicks } from "./gauge";
import { columnAt, countAxis, heightOf, isEmptyChart, labelledIndexes, lineX, nearestPoint } from "./scale";

describe("the axis of a count", () => {
  it("goes from zero to a round top, in at most four steps", () => {
    expect(countAxis(8)).toEqual({ top: 8, ticks: [0, 2, 4, 6, 8] });
    expect(countAxis(7)).toEqual({ top: 8, ticks: [0, 2, 4, 6, 8] });
    expect(countAxis(3)).toEqual({ top: 3, ticks: [0, 1, 2, 3] });
    expect(countAxis(40)).toEqual({ top: 40, ticks: [0, 10, 20, 30, 40] });
    expect(countAxis(55)).toEqual({ top: 60, ticks: [0, 20, 40, 60] });
    expect(countAxis(1234)).toEqual({ top: 1500, ticks: [0, 500, 1000, 1500] });
  });

  it("has one step when there is nothing to count, and whole steps for a fraction", () => {
    expect(countAxis(0)).toEqual({ top: 1, ticks: [0, 1] });
    expect(countAxis(0.4)).toEqual({ top: 1, ticks: [0, 1] });
  });

  it("places a value between the baseline and the top, never past them", () => {
    expect(heightOf(4, 8)).toBe(0.5);
    expect(heightOf(9, 8)).toBe(1);
    expect(heightOf(-1, 8)).toBe(0);
    expect(heightOf(3, 0)).toBe(0);
  });
});

describe("across the plot", () => {
  it("a line touches both edges, and a single point sits in the middle", () => {
    expect(lineX(0, 12)).toBe(0);
    expect(lineX(11, 12)).toBe(100);
    expect(lineX(0, 1)).toBe(50);
  });

  it("the pointer finds the nearest point, and the column under it", () => {
    expect(nearestPoint(0.49, 3)).toBe(1);
    expect(nearestPoint(1.4, 3)).toBe(2);
    expect(nearestPoint(-0.2, 3)).toBe(0);
    expect(columnAt(0.99, 4)).toBe(3);
    expect(columnAt(1, 4)).toBe(3);
    expect(columnAt(0.26, 4)).toBe(1);
  });

  it("writes few enough labels not to run into each other, always the last", () => {
    expect([...labelledIndexes(12, 6)].sort((a, b) => a - b)).toEqual([1, 3, 5, 7, 9, 11]);
    expect(labelledIndexes(84, 6).has(83)).toBe(true);
    expect(labelledIndexes(84, 6).size).toBeLessThanOrEqual(6);
    expect([...labelledIndexes(3, 6)].sort()).toEqual([0, 1, 2]);
  });
});

describe("a chart with nothing to draw", () => {
  it("is one with every value zero, or no value", () => {
    expect(isEmptyChart([[0, 0], [0, 0]])).toBe(true);
    expect(isEmptyChart([[]])).toBe(true);
    expect(isEmptyChart([[0, 0], [0, 1]])).toBe(false);
  });
});

describe("the meter", () => {
  it("lights no tick without a base, and all of them at 100%", () => {
    expect(litTicks(null)).toBe(0);
    expect(litTicks(0)).toBe(0);
    expect(litTicks(0.55)).toBe(11);
    expect(litTicks(1)).toBe(20);
    expect(litTicks(1.4)).toBe(20);
  });
});
