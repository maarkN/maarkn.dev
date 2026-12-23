import { clamp, ease, type Box } from "./math";

/**
 * The three scroll scenes of the end of the home (prototype motion.js), pure:
 * Trajetória's progress line, the pilot taking off the helmet and the hangar
 * coming closer. Each one paints only `transform` and `opacity`; the still
 * frame (the server's, reduced motion) is the last one.
 */

/** How much of Trajetória's line is orange: full once the list's end passes 65% of the screen. */
export const journey = (list: Box, vh: number) => clamp((vh * 0.65 - list.top) / Math.max(1, list.height));

/**
 * Where the portrait of About me rides, for its scene (D34, D38), every
 * length in px. The portrait sits in a box that may stick with `position:
 * sticky`: the whole frame from 761 px, the portrait itself below.
 *
 * - `from`: the box's top without the pin, from the section's top.
 * - `stick`: the top of the screen the box sticks at; `track`: how far the
 *   section scrolls while it stays there (0: no pin).
 * - `offset`: the portrait's top in the box; `size`: its side (the helmet
 *   fits in its height).
 * - `top` and `bottom`: the band of the screen the portrait must be inside to
 *   be whole: below the top bar, with room for the helmet rising, and above
 *   the bottom of the small viewport, whose height `bottom` also is.
 */
export type PilotStage = {
  from: number;
  stick: number;
  track: number;
  offset: number;
  size: number;
  top: number;
  bottom: number;
};

/** The removal's length, in screens: what the scroll takes to take the helmet off. */
export const REMOVAL = { min: 0.45, max: 0.7 } as const;

/** The portrait's top on the screen when the section's top is at `section` (the sticky box, followed). */
export const pilotTop = (section: number, stage: PilotStage) =>
  Math.min(Math.max(section + stage.from, stage.stick), section + stage.from + stage.track) + stage.offset;

/**
 * The section's top at which the portrait's top reaches `y` on the screen.
 * While the box is stuck the portrait stays at one `y` for the whole track:
 * `early` takes the first position of it (the pin starting), otherwise the
 * last (the pin letting go).
 */
function sectionAt(y: number, stage: PilotStage, early: boolean) {
  const stuck = stage.stick + stage.offset;
  const before = y - stage.offset - stage.from;
  return y > stuck || (early && y === stuck) ? before : before - stage.track;
}

/**
 * When the helmet comes off, as section tops: it starts once the portrait is
 * whole on the screen (`start`, its bottom reaching `bottom`) and takes
 * `length` px of scroll, inside the stretch in which the portrait stays
 * whole, between REMOVAL.min and REMOVAL.max screens. A screen too low for
 * the portrait to be whole with that length centres it on that stretch.
 */
export function helmetSpan(stage: PilotStage): { start: number; length: number } {
  const enter = sectionAt(stage.bottom - stage.size, stage, true);
  const leave = sectionAt(stage.top, stage, false);
  const whole = enter - leave;
  const length = clamp(whole, REMOVAL.min * stage.bottom, REMOVAL.max * stage.bottom);
  return { start: whole >= length ? enter : (enter + leave + length) / 2, length: Math.max(1, length) };
}

/**
 * How open the portrait is with the section's top at `section`: 0, the
 * helmet still and the photo closed, until the portrait is whole on the
 * screen; then the scroll takes the helmet off; 1 from the end of that on.
 * The same position paints the same frame, going down or up.
 */
export function portraitOpen(section: number, stage: PilotStage) {
  const { start, length } = helmetSpan(stage);
  return ease((start - section) / length);
}

/**
 * Whether the portrait stays open as the server drew it, the photo whole and
 * no helmet, for a page that came with it already on the screen (a link to
 * #about, a reload there, a slow page that answered late): the helmet is put
 * on only where the visitor does not see it. `was` is the last frame's answer
 * (`undefined` before the scene's first frame), `open` what the scroll gives
 * (`portraitOpen`), `top` the portrait's top on the screen and `size` its side.
 *
 * The first frame keeps it open when the portrait is on the screen and the
 * scroll would close it any bit. It stays so until the portrait is off the
 * screen, where the helmet comes back unseen, or the scroll opens it all the
 * way, where both frames are the same; from then on the scroll alone decides.
 */
export function arrivedOpen(
  was: boolean | undefined,
  { open, top, size, vh }: { open: number; top: number; size: number; vh: number },
): boolean {
  const seen = top < vh && top + size > 0;
  if (was === undefined) return seen && open < 1;
  return was && seen && open < 1;
}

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
 * helmet rises, turns and fades, and the ring turns with it. The helmet is
 * gone at 80%, before its rise takes it more than a fifth of the portrait
 * above it: the room the page leaves under the top bar (about.module.css).
 */
export function portraitFrame(open: number): PortraitFrame {
  const x = clamp(open);
  return {
    photo: Math.min(1, x * 1.02),
    helmet: {
      opacity: 1 - ease((x - 0.12) / 0.68),
      y: -14 * x,
      rotate: -9 * x,
      scale: 1 + 0.35 * x,
    },
    rings: -40 + x * 90,
  };
}

/** The hangar 14% closer while the contact's top is a screen below, at its size when it reaches the top. */
export const hangarScale = (section: Box, vh: number) => 1 + clamp(section.top / Math.max(1, vh)) * 0.14;
