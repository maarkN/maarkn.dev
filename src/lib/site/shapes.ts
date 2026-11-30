/**
 * The still image of each form of the projection (docs/design/projecao.md):
 * what a section shows until the particles arrive, and what it keeps showing
 * with reduced motion, data saving or without WebGL. Drawn by the server from
 * the same lines the particles walk (src/lib/projection/forms.ts), so the two
 * never tell different stories. Lines in a 400 × 400 box, dotted by the
 * stylesheet. Pure and deterministic: the same page always draws the same
 * image.
 */
import { BOX, circlePath, formLines, type FormKey, type Vec3 } from "@/lib/projection/forms";
import { GLOBE_RADIUS, greatCircle, project } from "@/lib/projection/globe";
import { DESTINATIONS, HOME_BASE, type DestinationKey } from "./home";

export const SHAPE_BOX = BOX;
const C = SHAPE_BOX / 2;

type Point = readonly [number, number] | Vec3;

/** Whole pixels: the lines are dotted, and decimals would only weigh on the page. */
const fixed = (n: number) => Math.round(n);

/** A polyline through the points; closed when asked. */
export function polyline(points: readonly Point[], closed = false): string {
  if (points.length === 0) return "";
  const [first, ...rest] = points;
  return `M${fixed(first![0])} ${fixed(first![1])}${rest.map(([x, y]) => `L${fixed(x)} ${fixed(y)}`).join("")}${closed ? "Z" : ""}`;
}

/* ── the globe ───────────────────────────────────────────────────────── */

/** The great circle from `a` to `b`, as the globe shows it. */
export const route = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => polyline(greatCircle(a, b));

/** Meridians and parallels on the visible side, every 30°. */
function graticule(): string[] {
  const lines: string[] = [];
  const steps = (count: number) => Array.from({ length: count + 1 }, (_, i) => i / count);
  for (let lon = -180; lon < 180; lon += 30) {
    const points = steps(20)
      .map((t) => project({ lat: -80 + 160 * t, lon }))
      .filter((p): p is [number, number] => p !== null);
    if (points.length > 1) lines.push(polyline(points));
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const points = steps(48)
      .map((t) => project({ lat, lon: -180 + 360 * t }))
      .filter((p): p is [number, number] => p !== null);
    if (points.length > 1) lines.push(polyline(points));
  }
  return lines;
}

export type Globe = {
  outline: string;
  grid: string[];
  home: readonly [number, number];
  places: Record<DestinationKey, { at: readonly [number, number]; route: string }>;
};

export function globe(): Globe {
  const places = {} as Globe["places"];
  for (const [key, place] of Object.entries(DESTINATIONS) as [DestinationKey, { lat: number; lon: number }][]) {
    places[key] = { at: project(place) ?? [C, C], route: route(HOME_BASE, place) };
  }
  return { outline: polyline(circlePath(GLOBE_RADIUS), true), grid: graticule(), home: project(HOME_BASE) ?? [C, C], places };
}

/* ── the other forms ─────────────────────────────────────────────────── */

export type ShapeKey = Exclude<FormKey, "globe" | "grid">;

export function shape(key: ShapeKey): string[] {
  return formLines(key).map(({ path, closed }) => polyline(path, closed));
}
