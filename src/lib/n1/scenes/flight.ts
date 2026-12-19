import { clamp, ease, type Box } from "../motion/math";

/**
 * How I work, the flight (spec `site-home`, "Como trabalho"; T10): the F1
 * cockpit the camera dives into, and the airliner's flight deck opening from
 * the centre, with the sun coming up and the horizon levelling. The scroll
 * through the pinned section drives it, until the visitor picks a scene; the
 * scenes after the second only come by the controls.
 *
 * Pure: what the stage paints is a function of where the section is, so the
 * same position paints the same frame, scrolling down or up. The page side is
 * src/components/n1/sections/flight/flight.tsx.
 */

/** The four scenes: process (F1 cockpit), agents (flight deck), leadership (intercom), resilience (cabin). */
export const SCENES = 4;

/** Past this much of the dive, the scroll moves the panel from the first scene to the second. */
export const AUTO_SWITCH = 0.78;

/**
 * The iris is the flight deck seen through an ellipse the shape of the screen,
 * centred a little above the middle (48%). Its scale is 2 × 0.79 × sweep^1.15,
 * times the deck's own zoom: the prototype's `ellipse(79% 79%)` clip at the
 * end of the dive, on a deck that zooms with its clip. At this scale the
 * ellipse covers every corner (from 1.443 up), so it is the open iris.
 */
export const IRIS_OPEN = 1.6;

/** Below this scale the iris is too small to show; it fades in over it. */
const IRIS_VISIBLE = 0.06;

/** The smallest scale written: the deck inside is counter-scaled by its inverse. */
const IRIS_MIN = 0.02;

/**
 * How far the dive has gone, 0–1: it starts when the section's top is a tenth
 * of a screen from the top of the viewport and ends when the pinned frame has
 * travelled the whole pin. `pin` is how far the frame stays pinned (the
 * section's height less the frame's); a short pin is stretched to 0.43 of a
 * screen, as in the prototype.
 */
export function flightSweep(section: Pick<Box, "top">, pin: number, vh: number): number {
  return ease((0.1 * vh - section.top) / Math.max(0.43 * vh, pin));
}

/** Whether the section is close enough to the screen to paint. */
export const flightInView = (section: Box, vh: number) =>
  section.top < 1.2 * vh && section.top + section.height > -0.2 * vh;

export type FlightFrame = {
  sweep: number;
  /** The camera into the F1 cockpit: its zoom and how far it sinks, in % of its height. */
  cockpitScale: number;
  cockpitY: number;
  /** The iris over the flight deck: its scale and opacity. */
  iris: number;
  irisOpacity: number;
  /** The flight deck's own zoom (1.28 → 1), as seen on screen. */
  deck: number;
  /** The rim of the iris, a cold line that fades as the iris opens. */
  rim: number;
  /** The sun over the deck and the attitude indicator. */
  sun: number;
  horizon: number;
  horizonAngle: number;
};

/** The frame at a point of the dive. */
export function flightFrame(sweep: number): FlightFrame {
  const s = clamp(sweep);
  const deck = 1 + 0.28 * (1 - s);
  const iris = Math.max(IRIS_MIN, 2 * 0.79 * s ** 1.15 * deck);
  const irisOpacity = clamp((iris - IRIS_MIN) / (IRIS_VISIBLE - IRIS_MIN));
  return {
    sweep: s,
    cockpitScale: 1 + 1.4 * s,
    cockpitY: 6 * s,
    iris,
    irisOpacity,
    deck,
    // A hint of a cold edge, no more: the prototype's cut is clean.
    rim: irisOpacity * (1 - ease((s - 0.3) / 0.55)) * 0.25,
    sun: 0.75 * s,
    horizon: 0.8 * s,
    horizonAngle: -36 * (1 - s),
  };
}

/** The transforms of a frame. The deck is counter-scaled inside the iris, so the iris clips it without resizing it. */
export function flightTransforms(frame: FlightFrame) {
  return {
    cockpit: `scale(${round(frame.cockpitScale)}) translateY(${round(frame.cockpitY)}%)`,
    iris: `scale(${round(frame.iris)})`,
    deck: `scale(${round(frame.deck / frame.iris)})`,
    horizon: `rotate(${round(frame.horizonAngle)}deg)`,
  };
}

/** The scene the scroll leads to at a point of the dive: the first, then the second. */
export const flightPhase = (sweep: number) => (sweep > AUTO_SWITCH ? 1 : 0);

/**
 * The scene the scroll moves to, or `null` to leave it: only between the
 * first two scenes, and never once the visitor has chosen one (`manual`) or
 * with reduced motion.
 */
export function scrolledScene({
  index,
  sweep,
  manual,
  reduced,
}: {
  index: number;
  sweep: number;
  manual: boolean;
  reduced: boolean;
}): number | null {
  if (manual || reduced || index > 1) return null;
  const phase = flightPhase(sweep);
  return phase === index ? null : phase;
}

/** The scene an arrow leads to: one step either way, from the last back to the first. */
export const stepScene = (index: number, direction: -1 | 1) => (index + direction + SCENES) % SCENES;

/**
 * How far the kicker above the panels moves down so it sits on the scene
 * shown: every panel is centred in a box the height of the tallest, so the
 * text never moves the layout, and the kicker follows the one on screen.
 */
export const kickerLift = (box: number, panel: number) => Math.max(0, (box - panel) / 2);

const round = (x: number) => Math.round(x * 10000) / 10000;
