/**
 * The arithmetic of N1's motion, pure: what a scene paints is a function of
 * where the page is, never of how it got there. The client side
 * (src/components/n1/motion/) reads the page and calls these.
 */

/** `x` held between `min` and `max` (0 and 1 by default). */
export const clamp = (x: number, min = 0, max = 1) => Math.max(min, Math.min(x, max));

/** From `a` to `b`, `x` of the way. */
export const lerp = (a: number, b: number, x: number) => a + (b - a) * x;

/** Smoothstep over 0–1: slow at both ends. The curve of every scroll scene. */
export function ease(x: number): number {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
}

/** A rectangle as the viewport sees it (`getBoundingClientRect`), only what the scenes read. */
export type Box = { top: number; height: number };

/**
 * How far an element has travelled through the viewport: 0 while its top is
 * still below the bottom edge, 1 once its bottom has passed the top edge.
 */
export function viewportProgress(box: Box, viewport: number): number {
  return clamp((viewport - box.top) / Math.max(1, viewport + box.height));
}

/** The frame the per-frame factors of the prototype were tuned at (60 Hz). */
export const FRAME_MS = 1000 / 60;

/**
 * `lerp(current, target, perFrame)` once per 60 Hz frame, for any frame time:
 * the same distance is covered in the same time at 60, 120 or 30 Hz.
 */
export function approach(current: number, target: number, perFrame: number, dt: number): number {
  const factor = 1 - Math.pow(1 - clamp(perFrame), Math.max(0, dt) / FRAME_MS);
  return lerp(current, target, factor);
}

/** The share of the way an exponential smoothing with time constant `tau` (ms) covers in `dt` ms. */
export const smoothing = (dt: number, tau: number) => 1 - Math.exp(-Math.max(0, dt) / tau);
