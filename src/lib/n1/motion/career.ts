import { clamp, ease, type Box } from "./math";

/**
 * The three scroll scenes of the end of the home (prototype motion.js), pure:
 * Trajetória's progress line, the pilot taking off the helmet and the hangar
 * coming closer. Each one paints only `transform` and `opacity`; the still
 * frame (the server's, reduced motion) is the last one.
 */

/** How much of Trajetória's line is orange: full once the list's end passes 65% of the screen. */
export const journey = (list: Box, vh: number) => clamp((vh * 0.65 - list.top) / Math.max(1, list.height));

/** How open the portrait is: 0 while it enters the screen, 1 once it has risen to the upper part. */
export const portraitOpen = (portrait: Box, vh: number) =>
  ease((vh * 0.85 - portrait.top) / Math.max(1, Math.min(vh * 0.48, portrait.height * 0.83)));

export type PortraitFrame = {
  /** The round window of the photo, as a scale (1: the whole photo). */
  photo: number;
  helmet: { opacity: number; y: number; rotate: number; scale: number };
  /** The ring of marks, in degrees. */
  rings: number;
};

/** The smallest window the photo is scaled to: below it, the window is not drawn at all. */
export const MIN_PHOTO = 0.02;

/**
 * The portrait at `open`: the photo opens as a circle (the prototype's
 * `circle(open × 51%)` of a round photo, so whole from 98% on), while the
 * helmet rises, turns and fades, and the ring turns with it.
 */
export function portraitFrame(open: number): PortraitFrame {
  const x = clamp(open);
  return {
    photo: Math.min(1, x * 1.02),
    helmet: {
      opacity: 1 - ease((x - 0.12) / 0.82),
      y: -14 * x,
      rotate: -9 * x,
      scale: 1 + 0.35 * x,
    },
    rings: -40 + x * 90,
  };
}

/** The portrait as the server draws it, and with reduced motion: the photo whole, no helmet. */
export const STILL_PORTRAIT = portraitFrame(1);

/** The hangar 14% closer while the contact's top is a screen below, at its size when it reaches the top. */
export const hangarScale = (section: Box, vh: number) => 1 + clamp(section.top / Math.max(1, vh)) * 0.14;
