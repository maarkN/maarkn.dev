import { clamp, ease } from "@/lib/n1/motion/math";

/**
 * The motion of the garage, pure (the prototype's motion.js:240-248): what
 * the section and the phone paint for where the page is, and the pass the
 * scroll makes through the three apps. The client side is
 * src/components/n1/sections/garage/garage.tsx, through the motion engine.
 */

/** Above this width the paper comes in on a diagonal; below it, straight. */
export const WEDGE_MIN_WIDTH = 1031;
/** The deepest the diagonal goes, as a share of the screen's height. */
export const WEDGE_DEPTH = 0.18;
/** The text column follows the diagonal down by this much of it. */
export const WEDGE_LIFT = 0.82;

export type GarageFrame = {
  /** 0 with the section's top at the foot of the screen, 1 with it at 22% from the top. */
  progress: number;
  /** 0 until the section's bottom passes 74% of the screen, then up to 1 as it leaves. */
  out: number;
};

/** Where the section is in its passage, from its box in the viewport. */
export function garageFrame(top: number, bottom: number, viewport: number): GarageFrame {
  const vh = Math.max(1, viewport);
  return { progress: ease((vh - top) / (0.78 * vh)), out: ease(-bottom / vh + 0.74) };
}

/**
 * How deep the diagonal is now, 0–1 of `WEDGE_DEPTH`: deep while the section
 * comes in, gone once it is read. None on narrow screens and with reduced motion.
 */
export function wedgeDepth({ progress }: GarageFrame, width: number, reduced: boolean): number {
  if (reduced || width < WEDGE_MIN_WIDTH) return 0;
  return Math.pow(1 - clamp(progress), 1.4);
}

export type PhonePose = { y: number; turn: number; roll: number; scale: number };

/** The phone lying back as it comes in, straight while read, turning away as it leaves. */
export function phonePose({ progress, out }: GarageFrame): PhonePose {
  const rest = 1 - progress;
  return {
    y: rest * 16 - out * 3,
    turn: rest * -51 + out * 37,
    roll: rest * 13 - out * 10,
    scale: 0.82 + 0.18 * progress,
  };
}

/** The most the pointer tilts the phone, in degrees. */
export const POINTER_TILT = { x: 5, y: 7 } as const;

/**
 * The tilt toward the pointer, from where it is over the phone's box: up to
 * `POINTER_TILT` at the edges, none at the centre or outside.
 */
export function pointerTilt(x: number, y: number, box: { left: number; top: number; width: number; height: number }) {
  const dx = clamp((x - box.left) / Math.max(1, box.width), -0.5, 1.5) - 0.5;
  const dy = clamp((y - box.top) / Math.max(1, box.height), -0.5, 1.5) - 0.5;
  return { x: clamp(-dy * 2, -1, 1) * POINTER_TILT.x, y: clamp(dx * 2, -1, 1) * POINTER_TILT.y };
}

/** The phone's `transform`, rounded so a still frame writes the same string. */
export function phoneTransform(pose: PhonePose, tilt: { x: number; y: number } = { x: 0, y: 0 }): string {
  const r = (n: number) => Math.round(n * 100) / 100;
  if (pose.y === 0 && pose.turn === 0 && pose.roll === 0 && pose.scale === 1 && tilt.x === 0 && tilt.y === 0) return "";
  return (
    `translate3d(0, ${r(pose.y)}%, 0) rotateX(${r(tilt.x)}deg) rotateY(${r(pose.turn + tilt.y)}deg) ` +
    `rotate(${r(pose.roll)}deg) scale(${Math.round(pose.scale * 1000) / 1000})`
  );
}

/** The still phone: straight, full size. */
export const STILL_POSE: PhonePose = { y: 0, turn: 0, roll: 0, scale: 1 };

/* ── the pass: the scroll through the three apps (D32, D36, D37) ─────────── */

/**
 * The pinned garage's track, in svh of scroll after the frame
 * (garage.module.css, `--lead` and `--step`, which a test holds equal): a
 * short lead on the home screen, so a link that lands on the section, or a
 * few pixels of scroll, does not open an app yet, then one step per app.
 * Eighty svh is about two turns of a mouse wheel or one swipe on a phone:
 * long enough to read the app that opened, short enough that the three
 * together stay under three screens.
 */
export const PASS_LEAD = 12;
export const PASS_STEP = 80;

export type GaragePass = {
  /** 0 on the home screen, then one per app passed: 1.5 is halfway through the second. */
  progress: number;
  /** The app the scroll is on, by its place in the list; `null` on the home screen. */
  step: number | null;
};

/** Rounded to a ten-thousandth, so a position paints the same frame from either side. */
const fine = (x: number) => Math.round(x * 10000) / 10000;

/**
 * Where the scroll is in the pass: `travel` px past the start of the pin, out
 * of the `length` the frame stays pinned for. Linear, as a progress bar is:
 * the same scroll moves the line by the same length in every step.
 */
export function garagePass(travel: number, length: number, steps: number): GaragePass {
  if (!(length > 0) || steps < 1) return { progress: 0, step: null };
  const lead = (length * PASS_LEAD) / (PASS_LEAD + steps * PASS_STEP);
  const progress = fine(clamp((travel - lead) / (length - lead)) * steps);
  return { progress, step: progress > 0 ? Math.min(steps - 1, Math.floor(progress)) : null };
}

/**
 * How full each step's line is, 0–1: the steps passed full, the current one
 * as far as the scroll went through it, the next ones empty.
 */
export const passMeters = (progress: number, steps: number): number[] =>
  Array.from({ length: steps }, (_, i) => fine(clamp(progress - i)));

/** Once the visitor chose (D37): the line of the app open is full, the others empty. */
export const restMeters = (step: number | null, steps: number): number[] =>
  Array.from({ length: steps }, (_, i) => (i === step ? 1 : 0));

/** Above this width the case is a column beside the phone; below it, under the list (and under the phone at 760). */
export const CASE_BESIDE_MIN_WIDTH = 1031;
/** At this width and below the section is one column: the cards, the phone, then the rest. */
export const ONE_COLUMN_MAX_WIDTH = 760;
/** Air under the phone when the pinned part ends with it (one column). */
export const PIN_AIR = 12;

/** The heights the pinned part is read from, in px from the top of the frame (offsets, so stickiness does not count). */
export type GarageLayout = {
  width: number;
  /** The frame's height and its padding at the bottom. */
  frame: number;
  padBottom: number;
  /** The bottom of the text and the list, of the links under them, of the phone's stage, and of the phone itself. */
  copy: number;
  more: number;
  stage: number;
  phone: number;
};

/**
 * How much of the frame must stay on the screen while it is pinned, from its
 * top (`--pin`; the CSS pins the frame at `min(--head, 100svh - --pin)`, so
 * a part taller than the screen is pinned by its bottom, never with its
 * bottom out of reach). Wide, the whole frame: the case is a column. Between
 * 761 and 1030 px, the two columns without the case, which comes under the
 * list. In one column, from the top to the phone's foot: the cards and the
 * whole phone, and what comes under the phone (its tools, the case, the
 * links) arrives when the pin lets go.
 */
export function pinnedPart(layout: GarageLayout): number {
  if (layout.width >= CASE_BESIDE_MIN_WIDTH) return Math.round(layout.frame);
  if (layout.width <= ONE_COLUMN_MAX_WIDTH) return Math.round(layout.phone + PIN_AIR);
  return Math.round(Math.max(layout.copy, layout.more, layout.stage) + layout.padBottom);
}
