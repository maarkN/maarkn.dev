/**
 * A seeded generator (a linear congruential one): the same seed gives the same
 * numbers, so a form is the same on every load, on the server's still image
 * and in the particles. Numbers in [0, 1).
 */
export function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
