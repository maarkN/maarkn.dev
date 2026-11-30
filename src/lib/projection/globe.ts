/**
 * The globe of "About me", seen from over the Atlantic so Goiânia and Europe
 * show. Shared by the still image (src/lib/site/shapes.ts) and the particles
 * (forms.ts): both place a city at the same spot, so the routes the still
 * image draws fall on the particles' land.
 *
 * Coordinates of the 400 × 400 box of the forms, y down; depth towards the
 * viewer.
 */

export const GLOBE_CENTER = 200;
export const GLOBE_RADIUS = 168;
const VIEW = { lat: 18, lon: -32 };

export type Geo = { lat: number; lon: number };

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Orthographic projection: `[x, y, depth]`, depth ≥ 0 on the visible side. */
export function project3({ lat, lon }: Geo): [number, number, number] {
  const φ = rad(lat);
  const λ = rad(lon - VIEW.lon);
  const φ0 = rad(VIEW.lat);
  const cosc = Math.sin(φ0) * Math.sin(φ) + Math.cos(φ0) * Math.cos(φ) * Math.cos(λ);
  const x = GLOBE_RADIUS * Math.cos(φ) * Math.sin(λ);
  const y = GLOBE_RADIUS * (Math.cos(φ0) * Math.sin(φ) - Math.sin(φ0) * Math.cos(φ) * Math.cos(λ));
  return [GLOBE_CENTER + x, GLOBE_CENTER - y, GLOBE_RADIUS * cosc];
}

/** Orthographic projection; `null` on the far side of the globe. */
export function project(place: Geo): [number, number] | null {
  const [x, y, depth] = project3(place);
  return depth < 0 ? null : [x, y];
}

function toVector({ lat, lon }: Geo): [number, number, number] {
  const φ = rad(lat);
  const λ = rad(lon);
  return [Math.cos(φ) * Math.cos(λ), Math.cos(φ) * Math.sin(λ), Math.sin(φ)];
}

function toGeo([x, y, z]: [number, number, number]): Geo {
  return { lat: (Math.asin(Math.max(-1, Math.min(1, z))) * 180) / Math.PI, lon: (Math.atan2(y, x) * 180) / Math.PI };
}

/** Points of the great circle from `a` to `b`, as the globe shows them. */
export function greatCircle(a: Geo, b: Geo, steps = 28): [number, number][] {
  const p = toVector(a);
  const q = toVector(b);
  const ω = Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
  const points: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const s = Math.sin(ω) || 1;
    const k0 = Math.sin((1 - t) * ω) / s;
    const k1 = Math.sin(t * ω) / s;
    const point = project(toGeo([k0 * p[0] + k1 * q[0], k0 * p[1] + k1 * q[1], k0 * p[2] + k1 * q[2]]));
    if (point) points.push(point);
  }
  return points;
}
