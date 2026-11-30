/**
 * The choreography of the home (docs/design/projecao.md), as pure functions:
 * which form the projection takes and where, given where the sections are;
 * how what is shown catches up with that; the guide line from the projection
 * to a tag; the arc a tag flies to the rail; the text that decodes. The page
 * measures and draws (src/components/site/stage); everything here is tested
 * without one.
 */
import type { FormKey } from "./forms";

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/* ── curves ──────────────────────────────────────────────────────────────── */

/** A CSS `cubic-bezier()`, solved for x by Newton's method then bisection. */
export function bezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  const slope = (a: number, b: number, s: number) => 3 * a * (1 - s) ** 2 + 6 * (b - a) * s * (1 - s) + 3 * (1 - b) * s * s;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let s = t;
    for (let i = 0; i < 6; i++) {
      const d = slope(x1, x2, s);
      if (Math.abs(d) < 1e-6) break;
      s -= (at(x1, x2, s) - t) / d;
    }
    if (s < 0 || s > 1 || Math.abs(at(x1, x2, s) - t) > 1e-4) {
      let [lo, hi] = [0, 1];
      for (let i = 0; i < 30; i++) {
        s = (lo + hi) / 2;
        if (at(x1, x2, s) < t) lo = s;
        else hi = s;
      }
    }
    return at(y1, y2, s);
  };
}

/** The two curves of docs/design/fundamentos.md: entering, and there and back. */
export const easeIn = bezier(0.2, 0.8, 0.2, 1);
export const easeInOut = bezier(0.65, 0, 0.35, 1);

/** How much of a gap closes in `dt` seconds when it halves every so often. */
export const approach = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);

/* ── the form and the place ─────────────────────────────────────────────── */

/**
 * Where a form is whole: from when this top (in the viewport) passes the
 * reading line. A section declares its form and its place; "What I solve"
 * declares two forms, the cloud as it starts and the grid halfway through.
 */
export type Station = { form: FormKey; top: number };

export type Target = { from: FormKey; to: FormKey; mix: number; rect: Rect };

/**
 * Which station rules and how far the next one has taken over. A station
 * rules from when its top passes `line`; the next one takes over during the
 * `span` before that, so scrolling back plays it backwards and a jump lands on
 * the station it reaches. Only tops: places are measured for these two.
 */
export function stationAt(stations: readonly Station[], line: number, span: number): { here: number; next: number; mix: number } {
  let here = 0;
  while (here < stations.length - 1 && stations[here + 1]!.top <= line) here++;
  const next = Math.min(here + 1, stations.length - 1);
  if (next === here) return { here, next, mix: 0 };
  return { here, next, mix: easeInOut(clamp((line + span - stations[next]!.top) / span)) };
}

/** The form and the place the projection should have, from `stationAt` and the two places. */
export function target(stations: readonly Station[], line: number, span: number, placeOf: (index: number) => Rect): Target {
  const { here, next, mix } = stationAt(stations, line, span);
  const from = placeOf(here);
  return {
    from: stations[here]!.form,
    to: stations[next]!.form,
    mix,
    rect: next === here ? from : mixRect(from, placeOf(next), mix),
  };
}

export const mixRect = (a: Rect, b: Rect, t: number): Rect => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  width: lerp(a.width, b.width, t),
  height: lerp(a.height, b.height, t),
});

/** The place, catching up with where it should be; `null` lands at once. */
export function chase(shown: Rect | null, wanted: Rect, dt: number, tau = 0.14): Rect {
  if (!shown) return wanted;
  return mixRect(shown, wanted, approach(dt, tau));
}

/**
 * What the engine shows: a blend of two point sets. `held` is a set copied
 * from the screen, for when the page jumps while a blend is half way.
 */
export type Shown = { a: FormKey | "held"; b: FormKey | "held"; mix: number };

/**
 * One frame closer to `wanted`. Along the scroll, the blend follows the
 * target. Off it (a jump, a link, a fast scroll), what is shown finishes the
 * way that leads there, then takes the next pair; half way through something
 * that leads nowhere, the caller holds what is on the screen (`hold`) and
 * that blends into where the visitor is.
 */
export function follow(shown: Shown, wanted: Target, dt: number): { shown: Shown; hold: boolean } {
  const { from, to } = wanted;
  if (shown.a === from && shown.b === to) {
    const mix = lerp(shown.mix, wanted.mix, approach(dt, 0.1));
    return { shown: { a: from, b: to, mix: Math.abs(mix - wanted.mix) < 1e-3 ? wanted.mix : mix }, hold: false };
  }
  const settled = shown.mix <= 1e-3 ? shown.a : shown.mix >= 1 - 1e-3 ? shown.b : null;
  if (settled === from) return { shown: { a: from, b: to, mix: 0 }, hold: false };
  if (settled === to) return { shown: { a: from, b: to, mix: 1 }, hold: false };
  const ahead = shown.b === from || shown.b === to;
  const behind = shown.a === from || shown.a === to;
  if (!ahead && !behind) {
    // Nothing shown leads there: from a whole form, blend into it; half way, hold what is on screen.
    if (settled !== null && settled !== "held") return { shown: { a: settled, b: from, mix: 0 }, hold: false };
    return { shown: { a: "held", b: from, mix: 0 }, hold: true };
  }
  const goal = ahead ? 1 : 0;
  const gap = goal - shown.mix;
  const step = Math.sign(gap) * Math.min(Math.abs(gap), Math.max(1.2 * dt, Math.abs(gap) * approach(dt, 0.12)));
  return { shown: { ...shown, mix: shown.mix + step }, hold: false };
}

/* ── the guide line ─────────────────────────────────────────────────────── */

/**
 * The guide line from a point of the projection to a tag: a shallow stretch,
 * an elbow, and a rise at 45° to the tag's edge (`edge.y`, between `left` and
 * `right`), aiming at the middle of it. Three points.
 */
export function guide(start: Point, edge: { left: number; right: number; y: number }, shallow = 0.22): Point[] {
  const middle = (edge.left + edge.right) / 2;
  const dir = Math.sign(middle - start.x) || 1;
  const rise = Math.abs(edge.y - start.y);
  const up = Math.sign(edge.y - start.y) || -1;
  const min = 24;
  // The stretch that lands the 45° on the middle of the edge, at least `min`.
  let run = Math.max(min, (Math.abs(middle - start.x) - rise) / (1 - shallow));
  let diagonal = Math.max(0, rise - shallow * run);
  const margin = Math.min(12, (edge.right - edge.left) / 4);
  const end = clamp(start.x + dir * (run + diagonal), edge.left + margin, edge.right - margin);
  // Clamped to the edge: what stays of the stretch keeps the 45°.
  const across = Math.abs(end - start.x);
  if (across !== run + diagonal) {
    run = Math.max(0, (across - rise) / (1 - shallow));
    diagonal = Math.max(0, across - run);
  }
  const elbow = { x: start.x + dir * run, y: start.y + up * shallow * run };
  return [start, elbow, { x: end, y: edge.y }];
}

/**
 * A lead from a point of the projection to a figure beside it: at 45° until
 * level with it, then straight to it. Straight when it is too close for that.
 */
export function lead(start: Point, end: Point): Point[] {
  const [dx, dy] = [end.x - start.x, end.y - start.y];
  if (Math.abs(dx) <= Math.abs(dy)) return [start, end];
  return [start, { x: start.x + Math.sign(dx) * Math.abs(dy), y: end.y }, end];
}

/* ── the flight ─────────────────────────────────────────────────────────── */

/**
 * Where a tag is `t` (0 to 1) of the way from its section to its place in the
 * rail: an arc that rises over the straight line, never above `ceiling` (the
 * top of the site, which would cover it), the size shrinking to the rail's. A
 * translation of the centre and a scale, for `transform`.
 */
export function flight(from: Rect, to: Rect, t: number, ceiling = -Infinity): { dx: number; dy: number; scale: number } {
  const e = easeInOut(clamp(t));
  const [ax, ay] = [from.x + from.width / 2, from.y + from.height / 2];
  const [bx, by] = [to.x + to.width / 2, to.y + to.height / 2];
  const lift = Math.min(220, Math.hypot(bx - ax, by - ay) * 0.35);
  const [cx, cy] = [(ax + bx) / 2, Math.max(Math.min(ay, by) - lift, Math.min(ceiling + from.height / 2, ay, by))];
  const x = (1 - e) ** 2 * ax + 2 * (1 - e) * e * cx + e * e * bx;
  const y = (1 - e) ** 2 * ay + 2 * (1 - e) * e * cy + e * e * by;
  return { dx: x - ax, dy: y - ay, scale: lerp(1, to.height / from.height || 1, e) };
}

/* ── the text that decodes ───────────────────────────────────────────────── */

const GLYPHS = "<>/\\[]{}=+*#%&01";

/**
 * A text decoding from the left: what `progress` (0 to 1) reached is the
 * text, the rest glyphs that change with `frame`. Spaces stay spaces, so the
 * width does not move.
 */
export function decode(text: string, progress: number, frame: number): string {
  const done = Math.floor(clamp(progress) * text.length);
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    out += i < done || c === " " ? c : GLYPHS[(i * 7 + frame * 13 + c.charCodeAt(0)) % GLYPHS.length];
  }
  return out;
}

/* ── how the frames go ──────────────────────────────────────────────────── */

/**
 * Whether the first frames say the device cannot keep up: the median gap
 * between them, once there are enough, above `limit` ms. A weak phone then
 * gets the still image instead of a slideshow.
 */
export function tooSlow(gaps: readonly number[], enough = 40, limit = 50): boolean {
  if (gaps.length < enough) return false;
  const sorted = [...gaps].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]! > limit;
}
