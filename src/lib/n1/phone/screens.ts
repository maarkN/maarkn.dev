/**
 * The screens of a demo: which way the new one slides in. Back to the app's
 * first screen slides from the left, any other screen from the right, and the
 * same screen again (a filter, a favourite) does not slide.
 */
export function slideDirection<S extends string>(from: S, to: S, first: S): -1 | 0 | 1 {
  if (from === to) return 0;
  return to === first ? -1 : 1;
}

/** How far (% of its width) and how long (ms) a screen slides in. The prototype's values. */
export const SLIDE = { distance: 10, duration: 245, from: 0.55 } as const;
