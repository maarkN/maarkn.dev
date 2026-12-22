import { clamp } from "./math";

/**
 * The line of a pass (D36), pure: the garage's three apps and How I work's
 * four scenes are both a pass the scroll makes through a few steps, and both
 * show it with the same line per step (src/components/n1/sections/
 * pass-line.tsx). `progress` is 0 before the first step and one per step
 * passed: 1.5 is halfway through the second.
 */

/** Rounded to a ten-thousandth, so a position paints the same frame from either side. */
const fine = (x: number) => Math.round(x * 10000) / 10000;

/**
 * How full each step's line is, 0–1: the steps passed full, the current one
 * as far as the scroll went through it, the next ones empty; all full at the
 * end of the pass.
 */
export const passLines = (progress: number, steps: number): number[] =>
  Array.from({ length: Math.max(0, steps) }, (_, i) => fine(clamp(progress - i)));
