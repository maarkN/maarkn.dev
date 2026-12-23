import { clamp, type Box } from "../motion/math";

/**
 * The stack (spec `site-home`, "Stack"): a race car in a wind tunnel, a beam
 * that scans it to the place of the area chosen, and the car crossing the
 * scene with the scroll. Pure: the page side is
 * src/components/n1/sections/flight/stack-art.tsx.
 */

/**
 * Where the beam stands for each area (Backend, Web & mobile, AI & data,
 * Infrastructure), in % of its run: from the car's nose to its rear wing, a
 * fifth of the car apart (the prototype's steps, moved onto the car: its
 * first one, 12%, fell before the nose).
 */
export const scanPosition = (area: number) => area * 21 + 20;

/** Whether the section is close enough to the screen to move the car. */
export const stackInView = (section: Box, vh: number) => section.top < 1.2 * vh && section.top + section.height > 0;

/**
 * How far the car has crossed, -1 to 1: 0 with the section's middle on the
 * screen's middle, 1 a screen before, -1 a screen after.
 */
export const carTravel = (section: Box, vh: number) =>
  clamp((section.top + section.height * 0.5 - vh * 0.5) / Math.max(1, vh), -1, 1);

/** The car at a point of its crossing: from the right to the left, a little lower, smaller as it leaves. */
export function carTransform(travel: number): string {
  if (travel === 0) return "none";
  const r = (x: number) => Math.round(x * 1000) / 1000;
  return `translate3d(${r(travel * 15)}%, ${r(travel * 3)}%, 0) scale(${r(1 - 0.08 * travel)})`;
}

/* ── the wind tunnel ─────────────────────────────────────────────────────── */

/** The tunnel never draws more often than this: at most 30 frames a second, with room for the timing of a 60 Hz screen. */
export const TUNNEL_FRAME_MS = 32;

/** Whether a frame at `now` draws the tunnel, the last drawing having been at `last`. */
export const tunnelDraws = (now: number, last: number) => now - last >= TUNNEL_FRAME_MS;

/** The canvas's own pixels for a box on screen: 1.6 of it, never past 1600 × 1200. */
export function tunnelSize(width: number, height: number) {
  return {
    width: Math.max(1, Math.ceil(Math.min(1600, width * 1.6))),
    height: Math.max(1, Math.ceil(Math.min(1200, height * 1.6))),
  };
}

/** How many lines of air cross the car. */
export const TUNNEL_LINES = 20;

export type TunnelLine = {
  /** Two cubic curves from the left edge past the right one: [x, y] points. */
  start: readonly [number, number];
  curves: readonly (readonly [number, number, number, number, number, number])[];
  /** Every fifth line is orange; the others are ice. */
  base: string;
  dash: string;
  /** The length of the dash and of the gap after it. */
  pattern: readonly [number, number];
};

/** The lines of air over a canvas of `w` × `h` pixels, as the prototype drew them. */
export function tunnelLines(w: number, h: number): TunnelLine[] {
  return Array.from({ length: TUNNEL_LINES }, (_, i) => {
    const y = h * (0.17 + i * 0.034);
    const warm = i % 5 === 0;
    return {
      start: [0, y],
      curves: [
        [0.2 * w, y, 0.35 * w, y - h * 0.085, 0.6 * w, y - h * 0.05],
        [0.73 * w, y - h * 0.022, 0.84 * w, y + h * 0.045, 1.1 * w, y + h * 0.02],
      ],
      base: warm ? "#ff702d63" : "#78edde3b",
      dash: warm ? "#fe772eab" : "#99fff2a0",
      pattern: [120 + i * 7, 390],
    };
  });
}

/** Where the dashes of line `i` are at `now` (ms): each line runs at its own pace. */
export const tunnelOffset = (i: number, now: number) => -(now * (0.19 + 0.008 * i) + i * 66);

/** The moment drawn when nothing moves (reduced motion): the dashes spread along the lines. */
export const TUNNEL_STILL = 2400;
