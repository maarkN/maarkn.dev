import { approach, clamp, lerp, smoothing } from "./math";

/**
 * The speed dial of the race: 80 km/h at rest, the scroll's speed on top, and
 * a bump while the car launches. Every step takes the frame's time, so the
 * dial settles in the same time at 60 and 120 Hz (the prototype's 0.21 per
 * frame was tuned at 60).
 */

export type Speed = {
  /** The scroll's speed, smoothed (km/h on the dial's scale). */
  velocity: number;
  /** What the dial shows before rounding. */
  current: number;
  /** The scroll position and the time of the last frame. */
  y: number;
  at: number;
  /** When the launch began (ms, the frame clock); far in the past when there is none. */
  launch: number;
};

export const IDLE_KMH = 80;
export const MAX_KMH = 327;
export const REV_BARS = 14;
/**
 * The scroll's share of the dial at most. The prototype's 245 stopped the dial
 * at 325 without a launch; 250 lets a fast scroll alone reach the ceiling the
 * spec names (`MAX_KMH`), and the dial still never shows more.
 */
export const SCROLL_KMH = 250;
const LAUNCH_MS = 1300;
const TRAIL_MS = 1130;

export const restingSpeed = (y = 0, at = 0): Speed => ({
  velocity: 0,
  current: IDLE_KMH,
  y,
  at,
  launch: -3000,
});

export type SpeedFrame = {
  speed: Speed;
  /** The dial's three digits. */
  dial: string;
  /** How many of the 14 bars are lit. */
  lit: number;
  /** The opacity of the speed trails. */
  trails: number;
  /** Something is still moving: ask for another frame. */
  moving: boolean;
};

export function speedFrame(previous: Speed, y: number, now: number): SpeedFrame {
  const dt = Math.max(1, now - previous.at);
  const scrolling = clamp((Math.abs(y - previous.y) / dt) * 54, 0, SCROLL_KMH);
  const velocity = lerp(previous.velocity, scrolling, smoothing(dt, 85));
  const launched = clamp((now - previous.launch) / LAUNCH_MS);
  const target = IDLE_KMH + velocity + (launched < 1 ? Math.sin(launched * Math.PI) * 118 : 0);
  const current = approach(previous.current, target, 0.21, dt);
  const value = Math.round(clamp(current, 0, MAX_KMH));
  return {
    speed: { velocity, current, y, at: now, launch: previous.launch },
    dial: String(value).padStart(3, "0"),
    lit: Math.min(REV_BARS, Math.round(value / 23)),
    trails: clamp(velocity / 180 + (1 - clamp((now - previous.launch) / TRAIL_MS)) * 0.8),
    moving: velocity > 0.07 || Math.abs(target - current) > 0.5 || launched < 1,
  };
}

/** The car launches again (the replay button, the first load at the top). */
export const launched = (speed: Speed, now: number): Speed => ({ ...speed, launch: now });
