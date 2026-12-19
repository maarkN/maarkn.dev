import { clamp, ease } from "@/lib/n1/motion/math";

/**
 * The motion of the garage, pure (the prototype's motion.js:240-248): what
 * the section and the phone paint for where the page is. The client side is
 * src/components/n1/phone/garage.tsx, through the motion engine.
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
