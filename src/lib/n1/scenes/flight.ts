import { clamp, ease, type Box } from "../motion/math";
import { passLines } from "../motion/pass";

/**
 * How I work, the flight (spec `site-home`, "Como trabalho" and "Como trabalho
 * pela rolagem"; T10, D33, D36): four scenes on one film. The camera dives
 * into the F1 cockpit while the airliner's flight deck opens from the centre
 * in an iris, with the sun coming up and the horizon levelling (Process to
 * Agents); it turns from the windscreen to the cabin intercom, which slides
 * in over the deck as the deck goes dark (Leadership); and the intercom moves
 * aside while the cabin opens behind it (Resilience). The scroll through the
 * pinned section drives the whole film, until the visitor picks a scene.
 *
 * The pin is cut in four equal parts, one per scene, and a line per scene
 * fills as the scroll goes through its part (the indicator, D36). Each change
 * of picture runs across the end of its part, so the panel and the pressed
 * step change, as the line fills, while both pictures share the screen.
 *
 * Pure: what the stage paints is a function of where the section is, so the
 * same position paints the same frame, scrolling down or up. The page side is
 * src/components/n1/sections/flight/flight.tsx.
 */

/** The four scenes: process (F1 cockpit), agents (flight deck), leadership (intercom), resilience (cabin). */
export const SCENES = 4;

/**
 * Where each change of picture runs, in scenes of travel (0 at the start of
 * the pin, `SCENES` at its end). The panel changes at each whole number, in
 * the middle of the change: the two turns halfway, the dive (whose iris
 * starts small) at 0.6 of its way. Earlier, the new picture was about three
 * quarters in while the words still told the scene before (the review of
 * group 14).
 */
export const DIVE = [0.4, 1.4] as const;
export const TO_INTERCOM = [1.65, 2.35] as const;
export const TO_CABIN = [2.65, 3.35] as const;

/** How far the flight deck turns away (and the intercom comes from), in % of the screen's width. */
const TURN = 14;
const INTERCOM_IN = 22;
const INTERCOM_OUT = 18;

/**
 * The iris is the flight deck seen through an ellipse the shape of the screen,
 * centred a little above the middle (48%). Its scale is 2 × 0.79 × dive^1.15,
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
 * How far the scroll has gone through the pin, in scenes: 0 when the frame
 * pins (the section's top at `stick`, the frame's sticky offset, 0 unless the
 * frame is taller than the screen) and `SCENES` when it lets go, `pin` later
 * (the section's height less the frame's).
 */
export function flightTravel(section: Pick<Box, "top">, pin: number, stick = 0): number {
  return SCENES * clamp((stick - section.top) / Math.max(1, pin));
}

/** Whether the section is close enough to the screen to paint. */
export const flightInView = (section: Box, vh: number) =>
  section.top < 1.2 * vh && section.top + section.height > -0.2 * vh;

/** The scene shown at a point of the travel: the one whose part of the pin it is in. */
export const flightStep = (travel: number) => Math.min(SCENES - 1, Math.max(0, Math.floor(travel)));

/**
 * How full each scene's line is (D36): the scenes passed are full, the current
 * one fills with the scroll through its part, the next ones are empty; all
 * four are full at the end of the pin.
 */
export const flightProgress = (travel: number) => passLines(travel, SCENES);

/** How far a change of picture has gone at a point of the travel, 0–1 (eased). */
const through = ([from, to]: readonly [number, number], travel: number) => ease((travel - from) / (to - from));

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

/** The dive's frame at a point of it, 0–1. */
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

/** A picture's place: across, in % of the screen's width; its zoom; its opacity. */
export type Placement = { x: number; scale: number; opacity: number };

export type FlightShot = {
  travel: number;
  /** The scene the panel shows, and each scene's line (0–1). */
  step: number;
  progress: number[];
  /** The dive and the iris (Process → Agents). */
  dive: FlightFrame;
  /** The F1 cockpit is hidden once the open iris covers it. */
  cockpit: number;
  /** The flight deck with its sun and lights, turning away (Agents → Leadership). */
  deck: Placement;
  /** The attitude indicator, which turns away with the deck. */
  horizon: { x: number; opacity: number };
  /** The intercom (Leadership) and the cabin under it (Resilience). */
  intercom: Placement;
  cabin: Placement;
};

/** Everything the stage paints at a point of the travel. */
export function flightShot(travel: number): FlightShot {
  const u = clamp(travel, 0, SCENES);
  const dive = flightFrame(through(DIVE, u));
  const turn = through(TO_INTERCOM, u);
  const open = through(TO_CABIN, u);
  return {
    travel: u,
    step: flightStep(u),
    progress: flightProgress(u),
    dive,
    cockpit: dive.sweep < 1 ? 1 : 0,
    // The deck goes dark ahead of the turn, and its instruments first, so the intercom comes in over the night.
    deck: { x: turn && -TURN * turn, scale: 1, opacity: 1 - clamp(turn / 0.75) },
    horizon: { x: turn && -TURN * turn, opacity: dive.horizon * (1 - clamp(turn / 0.4)) },
    // In from the right over the darkening deck, settling; then aside to the left, fading over the cabin.
    intercom: {
      x: INTERCOM_IN * (1 - turn) - INTERCOM_OUT * open,
      scale: 1 + 0.05 * (1 - turn) + 0.06 * open,
      opacity: clamp(turn / 0.6) * (1 - clamp((open - 0.15) / 0.75)),
    },
    // Behind the intercom, the cabin comes in first and settles from a little closer.
    cabin: { x: 4 * (1 - open), scale: 1.12 - 0.12 * open, opacity: clamp(open / 0.55) },
  };
}

/**
 * The transforms of a shot. The deck is counter-scaled inside the iris, so
 * the iris clips it without resizing it; the deck's turn moves the iris, the
 * sun and the lights together.
 */
export function flightTransforms(shot: FlightShot) {
  const { dive } = shot;
  const place = ({ x, scale }: Placement) =>
    round(x) === 0 && round(scale) === 1 ? "none" : `translateX(${round(x)}%) scale(${round(scale)})`;
  return {
    cockpit: `scale(${round(dive.cockpitScale)}) translateY(${round(dive.cockpitY)}%)`,
    iris: `scale(${round(dive.iris)})`,
    deck: `scale(${round(dive.deck / dive.iris)})`,
    turn: round(shot.deck.x) === 0 ? "none" : `translateX(${round(shot.deck.x)}%)`,
    horizon: `translateX(${round(shot.horizon.x)}vw) rotate(${round(dive.horizonAngle)}deg)`,
    intercom: place(shot.intercom),
    cabin: place(shot.cabin),
  };
}

/** The scene an arrow leads to: one step either way, from the last back to the first. */
export const stepScene = (index: number, direction: -1 | 1) => (index + direction + SCENES) % SCENES;

/**
 * How far the kicker above the panels moves down so it sits on the scene
 * shown: every panel is centred in a box the height of the tallest, so the
 * text never moves the layout, and the kicker follows the one on screen.
 */
export const kickerLift = (box: number, panel: number) => Math.max(0, (box - panel) / 2);

const round = (x: number) => Math.round(x * 10000) / 10000 || 0;
