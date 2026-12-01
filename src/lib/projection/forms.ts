/**
 * The forms of the projection (docs/design/projecao.md), one per section, and
 * the grid the chaos of "What I solve" becomes. One definition feeds both
 * pictures: the still image the server draws (lines through `path`, in
 * src/lib/site/shapes.ts) and the particles of the engine (points along the
 * same lines, plus clouds). Pure and deterministic: the same form and the same
 * number of points give the same points, on every load.
 *
 * Coordinates of a 400 × 400 box, y down, depth towards the viewer;
 * `formPoints` hands them over centred and scaled to [-1, 1], y up.
 */
import { isLand } from "./continents";
import { GLOBE_RADIUS, project3 } from "./globe";
import { random } from "./random";

export const BOX = 400;
const C = BOX / 2;

export type Vec3 = readonly [number, number, number];

export type FormKey = "lens" | "globe" | "helix" | "screens" | "chaos" | "grid" | "ribbon" | "orbits" | "knot" | "at";

/**
 * A line of the form: drawn by the still image (unless `still` is false) and,
 * when it has a `share`, walked by that share of the points, `spread` away
 * from it at most. `glow` is how bright its points are, 0 to 1.
 */
type Line = { path: Vec3[]; closed?: boolean; share: number; spread?: number; glow?: number; still?: false };
/** A cloud: only points, where `scatter` says (`null` means try again); `accent` points take the third beam. */
type Cloud = { scatter: (next: () => number) => Vec3 | null; share: number; glow?: number; accent?: true };
type Part = Line | Cloud;

const TAU = 2 * Math.PI;
const rad = (deg: number) => (deg * Math.PI) / 180;

function sample(count: number, at: (t: number) => Vec3): Vec3[] {
  return Array.from({ length: count + 1 }, (_, i) => at(i / count));
}

export const circlePath = (r: number, steps = 56): Vec3[] =>
  sample(steps, (t) => [C + r * Math.cos(t * TAU), C + r * Math.sin(t * TAU), 0]);

/** A circle of radius `rx` tilted until it looks `ry` tall, then turned by `angle`. */
function ring(rx: number, ry: number, angle = 0): Vec3[] {
  const depth = Math.sqrt(Math.max(0, rx * rx - ry * ry));
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return sample(56, (t) => {
    const [x, y] = [rx * Math.cos(t * TAU), ry * Math.sin(t * TAU)];
    return [C + x * cos - y * sin, C + x * sin + y * cos, depth * Math.sin(t * TAU)];
  });
}

/** A point in a ball of radius `r` around `[x, y, z]`, denser at the centre. */
function ball(next: () => number, r: number, [x, y, z]: Vec3 = [C, C, 0]): Vec3 {
  const θ = next() * TAU;
  const φ = Math.acos(2 * next() - 1);
  const d = r * Math.cbrt(next()) ** 1.4;
  return [x + d * Math.sin(φ) * Math.cos(θ), y + d * Math.sin(φ) * Math.sin(θ), z + d * Math.cos(φ)];
}

const line = (path: Vec3[], share = 0, more: Partial<Line> = {}): Line => ({ path, share, ...more });

/* ── the forms ───────────────────────────────────────────────────────────── */

/** The opening: an open lens, its rings and the light around it. */
function lens(): Part[] {
  return [
    line(circlePath(170), 0.13, { closed: true, spread: 5, glow: 0.8 }),
    line(circlePath(128), 0.1, { closed: true, spread: 4, glow: 0.7 }),
    line(circlePath(84), 0.07, { closed: true, spread: 4, glow: 0.7 }),
    line(circlePath(40), 0.04, { closed: true, spread: 3, glow: 0.9 }),
    line(ring(170, 58, -0.35), 0.12, { closed: true, spread: 4, glow: 1 }),
    { scatter: (next) => ball(next, 185), share: 0.54, glow: 0.55 },
  ];
}

/**
 * About me: the land of the side the view shows, thin ocean, the rim, and
 * Goiânia. The still image draws the rim, the meridians and the routes
 * (src/lib/site/shapes.ts), from the same projection.
 */
function globe(): Part[] {
  const surface = (land: boolean) => (next: () => number) => {
    const lat = (Math.asin(2 * next() - 1) * 180) / Math.PI;
    const lon = next() * 360 - 180;
    const [x, y, depth] = project3({ lat, lon });
    if (depth < 0 || isLand(lat, lon) !== land) return null;
    return [x, y, depth] as Vec3;
  };
  const home = project3({ lat: -16.68, lon: -49.25 });
  return [
    { scatter: surface(true), share: 0.66, glow: 0.95 },
    { scatter: surface(false), share: 0.1, glow: 0.3 },
    line(circlePath(GLOBE_RADIUS), 0.22, { closed: true, spread: 6, glow: 0.55 }),
    { scatter: (next) => ball(next, 8, home), share: 0.015, glow: 0.6, accent: true },
  ];
}

/** Experience: a helix with three nodes, the three most recent places. */
function helix(): Part[] {
  const at = (phase: number) => (t: number): Vec3 => [
    C + 110 * Math.sin(t * 3 * TAU + phase),
    30 + 340 * t,
    110 * Math.cos(t * 3 * TAU + phase),
  ];
  const strands = [0, Math.PI].map((phase) => line(sample(72, at(phase)), 0.33, { spread: 7, glow: 0.75 }));
  const rungs = [0.17, 0.5, 0.83].map((t) => line([at(0)(t), at(Math.PI)(t)], 0.07, { spread: 4, glow: 1 }));
  const nodes = [0.17, 0.5, 0.83].map((t): Cloud => ({ scatter: (next) => ball(next, 24, at(0)(t)), share: 0.02, glow: 0.55, accent: true }));
  return [...strands, ...rungs, ...nodes];
}

/** Success cases: three screens, stacked in depth. */
function screens(): Part[] {
  return [
    [-30, 60],
    [0, 20],
    [30, -20],
  ].flatMap(([dx, dy]) => {
    const z = dx! * 2;
    const corners: Vec3[] = [
      [70 + dx!, 110 + dy!, z],
      [300 + dx!, 80 + dy!, z],
      [330 + dx!, 230 + dy!, z],
      [100 + dx!, 260 + dy!, z],
    ];
    const [a, b, c, d] = corners as [Vec3, Vec3, Vec3, Vec3];
    const mix = (p: Vec3, q: Vec3, t: number): Vec3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2]];
    // Scan lines: 14 rows across the screen.
    const fill: Cloud = {
      scatter: (next) => {
        const v = (Math.floor(next() * 14) + 0.5) / 14;
        return mix(mix(a, d, v), mix(b, c, v), next());
      },
      share: 0.2,
      glow: 0.45,
    };
    return [line(corners, 0.13, { closed: true, spread: 2.5, glow: 0.9 }), fill];
  });
}

/**
 * What I solve, the mess: loose strokes and a grid beside them in the still
 * image, which shows both states at once; a cloud of points in the
 * particles, which become `grid` as the section is read.
 */
function chaos(): Part[] {
  const next = random(7);
  const strokes: Line[] = [];
  for (let i = 0; i < 14; i++) {
    const x = 30 + next() * 150;
    const y = 40 + next() * 320;
    const a = next() * Math.PI;
    const l = 14 + next() * 30;
    strokes.push(line([[x, y, 0], [x + l * Math.cos(a), y + l * Math.sin(a), 0]]));
  }
  const columns = Array.from({ length: 4 }, (_, col) => line([[220 + col * 46, 70, 0], [220 + col * 46, 330, 0]]));
  const rows = Array.from({ length: 6 }, (_, row) => line([[220, 70 + row * 52, 0], [358, 70 + row * 52, 0]]));
  const cloud: Cloud = {
    scatter: (n) => [20 + n() * 360, 20 + n() * 360, (n() - 0.5) * 260],
    share: 1,
    glow: 0.7,
  };
  return [...strokes, ...columns, ...rows, cloud];
}

/** What I solve, organised: the grid the cloud settles into. Points only. */
function grid(): Part[] {
  const at = (i: number) => 60 + i * 70;
  const lines = Array.from({ length: 5 }, (_, i) => [
    line([[at(i), at(0), 0], [at(i), at(4), 0]], 0.08, { spread: 1.5, glow: 0.6, still: false }),
    line([[at(0), at(i), 0], [at(4), at(i), 0]], 0.08, { spread: 1.5, glow: 0.6, still: false }),
  ]).flat();
  const nodes: Cloud = {
    scatter: (next) => ball(next, 7, [at(Math.floor(next() * 5)), at(Math.floor(next() * 5)), 0]),
    share: 0.2,
    glow: 1,
  };
  return [...lines, nodes];
}

/** The process: a ribbon in ∞, the cycle with the client. */
function ribbon(): Part[] {
  const lemniscate = (scale: number, lift: number) =>
    sample(80, (t) => {
      const a = t * TAU;
      const d = 1 + Math.sin(a) ** 2;
      return [C + (scale * Math.cos(a)) / d, C + lift + (scale * Math.sin(a) * Math.cos(a)) / d, 0.25 * scale * Math.sin(2 * a)];
    });
  return [
    line(lemniscate(176, 0), 0.38, { closed: true, spread: 6, glow: 0.8 }),
    line(lemniscate(150, 8), 0.33, { closed: true, spread: 6, glow: 0.7 }),
    line(lemniscate(124, 16), 0.29, { closed: true, spread: 6, glow: 0.6 }),
  ];
}

/** Technologies: a core and six orbits, the six groups. */
function orbits(): Part[] {
  return [
    { ...line(circlePath(34), 0, { closed: true }) },
    { scatter: (next) => ball(next, 36), share: 0.22, glow: 1 },
    ...Array.from({ length: 6 }, (_, i) => line(ring(176, 52, (i * Math.PI) / 6), 0.13, { closed: true, spread: 3, glow: 0.7 })),
  ];
}

/** Personal projects: a knot, the workbench. */
function knot(): Part[] {
  const trefoil = (scale: number) =>
    sample(120, (t) => {
      const a = t * TAU;
      return [
        C + scale * (Math.sin(a) + 2 * Math.sin(2 * a)),
        C + scale * (Math.cos(a) - 2 * Math.cos(2 * a)),
        -1.4 * scale * Math.sin(3 * a),
      ];
    });
  return [line(trefoil(56), 0.55, { closed: true, spread: 8, glow: 0.8 }), line(trefoil(50), 0.45, { closed: true, spread: 7, glow: 0.65 })];
}

/** Contact: an @. The ring, then one stroke: down its right side, a hook, and the wide arc that stops short below. */
function at(): Part[] {
  const stem: Vec3[] = [
    [C + 64, C - 64, 0],
    [C + 64, C + 30, 0],
  ];
  const hook = sample(12, (t) => {
    const θ = Math.PI * (1 - t);
    return [C + 104 + 40 * Math.cos(θ), C + 30 + 40 * Math.sin(θ), 0];
  });
  const arc = sample(64, (t) => {
    const θ = rad(12 - 312 * t);
    return [C + 150 * Math.cos(θ), C + 150 * Math.sin(θ), 0];
  });
  return [
    line(circlePath(64), 0.3, { closed: true, spread: 9, glow: 0.85 }),
    line([...stem, ...hook, ...arc], 0.7, { spread: 10, glow: 0.75 }),
  ];
}

const FORMS: Record<FormKey, () => Part[]> = { lens, globe, helix, screens, chaos, grid, ribbon, orbits, knot, at };

/* ── the still image ─────────────────────────────────────────────────────── */

/** The lines of a form, for the still image: `[path, closed]` in the box. */
export function formLines(key: FormKey): { path: Vec3[]; closed: boolean }[] {
  return FORMS[key]().flatMap((part) =>
    "path" in part && part.still !== false ? [{ path: part.path, closed: part.closed ?? false }] : [],
  );
}

/* ── the points ──────────────────────────────────────────────────────────── */

/** A walk along a polyline, by length. */
function walker(path: Vec3[]) {
  const lengths = [0];
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1]!, path[i]!];
    lengths.push(lengths[i - 1]! + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const total = lengths[lengths.length - 1]!;
  return (u: number): Vec3 => {
    if (path.length === 1 || total === 0) return path[0]!;
    const s = u * total;
    let i = 1;
    while (i < lengths.length - 1 && lengths[i]! < s) i++;
    const [a, b] = [path[i - 1]!, path[i]!];
    const k = (s - lengths[i - 1]!) / (lengths[i]! - lengths[i - 1]! || 1);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  };
}

const seedOf = (key: string) => [...key].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 2166136261);

/** Values per point in what `formPoints` returns: x, y, z, glow. */
export const STRIDE = 4;

/**
 * `count` points of a form: x, y (up) and z in [-1, 1] (a spread may lean a
 * little past it), and the glow, in (0, 1]; an accent point (Goiânia, the
 * helix's nodes) carries 1 more, and takes the third beam. Shuffled, so a
 * change of form moves every point to anywhere in the next one, not part to
 * part.
 */
/** A little dust around every form, wider than it. */
const dust: Cloud = { scatter: (next) => ball(next, 215), share: 0.04, glow: 0.4 };

export function formPoints(key: FormKey, count: number): Float32Array {
  const parts = [...FORMS[key]().filter((part) => part.share > 0), dust];
  const total = parts.reduce((sum, part) => sum + part.share, 0);
  const next = random(seedOf(key));
  const out = new Float32Array(count * STRIDE);
  let index = 0;
  parts.forEach((part, p) => {
    const n = p === parts.length - 1 ? count - index : Math.min(count - index, Math.round((count * part.share) / total));
    const walk = "path" in part ? walker(part.closed ? [...part.path, part.path[0]!] : part.path) : null;
    const spread = "path" in part ? (part.spread ?? 0) : 0;
    for (let k = 0; k < n; k++, index++) {
      let point: Vec3 | null = null;
      if (walk) {
        const [x, y, z] = walk(next());
        const jitter = () => (next() + next() - 1) * spread;
        point = [x + jitter(), y + jitter(), z + jitter()];
      } else {
        for (let attempt = 0; attempt < 400 && !point; attempt++) point = (part as Cloud).scatter(next);
        point ??= [C, C, 0];
      }
      const o = index * STRIDE;
      out[o] = (point[0] - C) / C;
      out[o + 1] = (C - point[1]) / C;
      out[o + 2] = point[2] / C;
      out[o + 3] = (part.glow ?? 0.7) * (0.45 + 0.55 * next()) + ("accent" in part && part.accent ? 1 : 0);
    }
  });
  // Fisher–Yates, a point at a time.
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    for (let v = 0; v < STRIDE; v++) {
      const t = out[i * STRIDE + v]!;
      out[i * STRIDE + v] = out[j * STRIDE + v]!;
      out[j * STRIDE + v] = t;
    }
  }
  return out;
}
