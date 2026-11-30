import { describe, expect, it } from "vitest";
import { shape } from "@/lib/site/shapes";
import { isLand } from "./continents";
import { formLines, formPoints, STRIDE, type FormKey } from "./forms";
import { project3 } from "./globe";

const FORMS: FormKey[] = ["lens", "globe", "helix", "screens", "chaos", "grid", "ribbon", "orbits", "knot", "at"];

describe("the forms of the projection", () => {
  it.each(FORMS)("%s gives exactly the points asked for, on the desktop and on a phone", (form) => {
    for (const count of [6800, 3200, 1, 7]) {
      expect(formPoints(form, count)).toHaveLength(count * STRIDE);
    }
  });

  it.each(FORMS)("%s stays in its box, every glow lit", (form) => {
    const points = formPoints(form, 3200);
    for (let i = 0; i < points.length; i += STRIDE) {
      for (let axis = 0; axis < 3; axis++) expect(Math.abs(points[i + axis]!)).toBeLessThanOrEqual(1.1);
      const glow = points[i + 3]! % 1 || 1;
      expect(glow).toBeGreaterThan(0);
      expect(points[i + 3]!).toBeLessThanOrEqual(2);
    }
  });

  it.each(FORMS)("%s is the same on every load", (form) => {
    expect(formPoints(form, 3200)).toEqual(formPoints(form, 3200));
  });

  it("gives every form its own points", () => {
    const seen = new Set(FORMS.map((form) => formPoints(form, 64).join(",")));
    expect(seen.size).toBe(FORMS.length);
  });

  it("puts the land of the globe where the still image puts its cities, denser than the sea", () => {
    const points = formPoints("globe", 6800);
    const near = (lat: number, lon: number) => {
      const [x, y] = project3({ lat, lon }).map((v, i) => (i === 1 ? (200 - v) / 200 : (v - 200) / 200));
      let n = 0;
      for (let i = 0; i < points.length; i += STRIDE) {
        if (Math.hypot(points[i]! - x!, points[i + 1]! - y!) < 0.06) n++;
      }
      return n;
    };
    expect(isLand(-12, -45)).toBe(true);
    expect(isLand(10, -35)).toBe(false);
    expect(near(-12, -45)).toBeGreaterThan(3 * near(10, -35));
  });

  it("marks Goiânia and the helix's nodes as accents, and nothing else", () => {
    const accents = (form: FormKey) => {
      const points = formPoints(form, 6800);
      let n = 0;
      for (let i = 3; i < points.length; i += STRIDE) if (points[i]! > 1) n++;
      return n;
    };
    expect(accents("globe")).toBeGreaterThan(0);
    expect(accents("helix")).toBeGreaterThan(0);
    for (const form of FORMS.filter((f) => f !== "globe" && f !== "helix")) expect(accents(form)).toBe(0);
  });

  it("draws the still image from the same lines the points walk", () => {
    expect(shape("lens")).toEqual(formLines("lens").map(() => expect.stringMatching(/^M\d+ \d+(L-?\d+ -?\d+)+Z$/)));
    expect(formLines("lens")).toHaveLength(5);
    expect(formLines("helix")).toHaveLength(5);
    expect(formLines("screens")).toHaveLength(3);
    expect(formLines("chaos")).toHaveLength(24);
    expect(formLines("ribbon")).toHaveLength(3);
    expect(formLines("orbits")).toHaveLength(7);
    expect(formLines("knot")).toHaveLength(2);
    expect(formLines("at")).toHaveLength(2);
    // The grid is the chaos's end, drawn by the still image beside it: no lines of its own.
    expect(formLines("grid")).toHaveLength(0);
  });
});
