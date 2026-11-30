/**
 * The still image of each form of the projection (docs/design/projecao.md):
 * what a section shows until `rebrand-04-projection` puts the particles in
 * motion, and what it keeps showing with reduced motion or without WebGL.
 * Lines in a 400 × 400 box, drawn dotted by the stylesheet. Pure and
 * deterministic: the same page always draws the same image.
 */
import { DESTINATIONS, HOME_BASE, type DestinationKey } from "./home";

export const SHAPE_BOX = 400;
const C = SHAPE_BOX / 2;

type Point = readonly [number, number];

/** Whole pixels: the lines are dotted, and decimals would only weigh on the page. */
const fixed = (n: number) => Math.round(n);

/** A polyline through the points; closed when asked. */
export function polyline(points: readonly Point[], closed = false): string {
  if (points.length === 0) return "";
  const [first, ...rest] = points;
  return `M${fixed(first![0])} ${fixed(first![1])}${rest.map(([x, y]) => `L${fixed(x)} ${fixed(y)}`).join("")}${closed ? "Z" : ""}`;
}

function sample(count: number, at: (t: number) => Point): Point[] {
  return Array.from({ length: count + 1 }, (_, i) => at(i / count));
}

const circle = (r: number, cx = C, cy = C) =>
  polyline(sample(56, (t) => [cx + r * Math.cos(t * 2 * Math.PI), cy + r * Math.sin(t * 2 * Math.PI)]), true);

const ellipse = (rx: number, ry: number, angle = 0) => {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return polyline(
    sample(56, (t) => {
      const x = rx * Math.cos(t * 2 * Math.PI);
      const y = ry * Math.sin(t * 2 * Math.PI);
      return [C + x * cos - y * sin, C + x * sin + y * cos];
    }),
    true,
  );
};

/** A seeded generator: the chaos of "What I solve" is the same on every load. */
function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/* ── the globe ───────────────────────────────────────────────────── */

/** Where the globe looks from: over the Atlantic, so Goiânia and Europe show. */
const VIEW = { lat: 18, lon: -32 };
const RADIUS = 168;
const rad = (deg: number) => (deg * Math.PI) / 180;

type Geo = { lat: number; lon: number };

/** Orthographic projection; `null` on the far side of the globe. */
export function project({ lat, lon }: Geo): Point | null {
  const φ = rad(lat);
  const λ = rad(lon - VIEW.lon);
  const φ0 = rad(VIEW.lat);
  const cosc = Math.sin(φ0) * Math.sin(φ) + Math.cos(φ0) * Math.cos(φ) * Math.cos(λ);
  if (cosc < 0) return null;
  const x = RADIUS * Math.cos(φ) * Math.sin(λ);
  const y = RADIUS * (Math.cos(φ0) * Math.sin(φ) - Math.sin(φ0) * Math.cos(φ) * Math.cos(λ));
  return [C + x, C - y];
}

function toVector({ lat, lon }: Geo): [number, number, number] {
  const φ = rad(lat);
  const λ = rad(lon);
  return [Math.cos(φ) * Math.cos(λ), Math.cos(φ) * Math.sin(λ), Math.sin(φ)];
}

function toGeo([x, y, z]: [number, number, number]): Geo {
  return { lat: (Math.asin(Math.max(-1, Math.min(1, z))) * 180) / Math.PI, lon: (Math.atan2(y, x) * 180) / Math.PI };
}

/** The great circle from `a` to `b`, as the globe shows it. */
export function route(a: Geo, b: Geo, steps = 28): string {
  const p = toVector(a);
  const q = toVector(b);
  const ω = Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
  const points: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const s = Math.sin(ω) || 1;
    const k0 = Math.sin((1 - t) * ω) / s;
    const k1 = Math.sin(t * ω) / s;
    const point = project(toGeo([k0 * p[0] + k1 * q[0], k0 * p[1] + k1 * q[1], k0 * p[2] + k1 * q[2]]));
    if (point) points.push(point);
  }
  return polyline(points);
}

/** Meridians and parallels on the visible side, every 30°. */
function graticule(): string[] {
  const lines: string[] = [];
  for (let lon = -180; lon < 180; lon += 30) {
    const points = sample(20, (t) => [lon, -80 + 160 * t] as const)
      .map(([l, lat]) => project({ lat, lon: l }))
      .filter((p): p is Point => p !== null);
    if (points.length > 1) lines.push(polyline(points));
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const points = sample(48, (t) => [-180 + 360 * t, lat] as const)
      .map(([lon, l]) => project({ lat: l, lon }))
      .filter((p): p is Point => p !== null);
    if (points.length > 1) lines.push(polyline(points));
  }
  return lines;
}

export type Globe = {
  outline: string;
  grid: string[];
  home: Point;
  places: Record<DestinationKey, { at: Point; route: string }>;
};

export function globe(): Globe {
  const places = {} as Globe["places"];
  for (const [key, place] of Object.entries(DESTINATIONS) as [DestinationKey, Geo][]) {
    places[key] = { at: project(place) ?? [C, C], route: route(HOME_BASE, place) };
  }
  return { outline: circle(RADIUS), grid: graticule(), home: project(HOME_BASE) ?? [C, C], places };
}

/* ── the other forms ─────────────────────────────────────────────── */

export type ShapeKey = "lens" | "helix" | "screens" | "chaos" | "ribbon" | "orbits" | "knot" | "at";

function lens(): string[] {
  return [circle(170), circle(128), circle(84), circle(40), ellipse(170, 58, -0.35)];
}

function helix(): string[] {
  const strand = (phase: number) =>
    polyline(sample(72, (t) => [C + 110 * Math.sin(t * 3 * 2 * Math.PI + phase), 30 + 340 * t]));
  const rungs = [0.17, 0.5, 0.83].map((t) => {
    const y = 30 + 340 * t;
    const x = 110 * Math.sin(t * 3 * 2 * Math.PI);
    return polyline([
      [C + x, y],
      [C - x, y],
    ]);
  });
  return [strand(0), strand(Math.PI), ...rungs];
}

function screens(): string[] {
  const screen = (dx: number, dy: number) =>
    polyline(
      [
        [70 + dx, 110 + dy],
        [300 + dx, 80 + dy],
        [330 + dx, 230 + dy],
        [100 + dx, 260 + dy],
      ],
      true,
    );
  return [screen(-30, 60), screen(0, 20), screen(30, -20)];
}

function chaos(): string[] {
  const next = random(7);
  const lines: string[] = [];
  // Loose strokes on the left, a grid on the right: the mess that gets organised.
  for (let i = 0; i < 14; i++) {
    const x = 30 + next() * 150;
    const y = 40 + next() * 320;
    const a = next() * Math.PI;
    const l = 14 + next() * 30;
    lines.push(
      polyline([
        [x, y],
        [x + l * Math.cos(a), y + l * Math.sin(a)],
      ]),
    );
  }
  for (let col = 0; col < 4; col++) {
    lines.push(
      polyline([
        [220 + col * 46, 70],
        [220 + col * 46, 330],
      ]),
    );
  }
  for (let row = 0; row < 6; row++) {
    lines.push(
      polyline([
        [220, 70 + row * 52],
        [358, 70 + row * 52],
      ]),
    );
  }
  return lines;
}

function ribbon(): string[] {
  const lemniscate = (scale: number, lift: number) =>
    polyline(
      sample(80, (t) => {
        const a = t * 2 * Math.PI;
        const d = 1 + Math.sin(a) ** 2;
        return [C + (scale * Math.cos(a)) / d, C + lift + (scale * Math.sin(a) * Math.cos(a)) / d];
      }),
      true,
    );
  return [lemniscate(176, 0), lemniscate(150, 8), lemniscate(124, 16)];
}

function orbits(): string[] {
  return [circle(34), ...Array.from({ length: 6 }, (_, i) => ellipse(176, 52, (i * Math.PI) / 6))];
}

function knot(): string[] {
  const trefoil = (scale: number) =>
    polyline(
      sample(120, (t) => {
        const a = t * 2 * Math.PI;
        return [C + scale * (Math.sin(a) + 2 * Math.sin(2 * a)), C + scale * (Math.cos(a) - 2 * Math.cos(2 * a))];
      }),
      true,
    );
  return [trefoil(56), trefoil(50)];
}

function at(): string[] {
  // The ring, then one stroke: down its right side, a hook, and the wide arc
  // that goes around and stops short below.
  const stem: Point[] = [
    [C + 64, C - 64],
    [C + 64, C + 30],
  ];
  const hook = sample(12, (t) => {
    const θ = Math.PI * (1 - t);
    return [C + 104 + 40 * Math.cos(θ), C + 30 + 40 * Math.sin(θ)];
  });
  const arc = sample(64, (t) => {
    const θ = rad(12 - 312 * t);
    return [C + 150 * Math.cos(θ), C + 150 * Math.sin(θ)];
  });
  return [circle(64), polyline([...stem, ...hook, ...arc])];
}

const SHAPES: Record<ShapeKey, () => string[]> = { lens, helix, screens, chaos, ribbon, orbits, knot, at };

export function shape(key: ShapeKey): string[] {
  return SHAPES[key]();
}
