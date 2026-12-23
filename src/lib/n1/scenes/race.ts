import { clamp } from "@/lib/n1/motion/math";
import { heroFrame, heroInView, type HeroFrame, type HeroInput } from "@/lib/n1/motion/hero";
import { IDLE_KMH, REV_BARS, speedFrame, type Speed, type SpeedFrame } from "@/lib/n1/motion/speed";

/**
 * The race at the start of the home (group 4, T1): the opening, the
 * engineering lap and the performance lap over one track. Pure: the page side
 * (src/components/n1/sections/race/race-stage.tsx) reads the boxes and paints
 * what these return. The camera, the car and the dial are the prototype's
 * (`heroFrame`, `speedFrame` in src/lib/n1/motion/); this adds what only the
 * race needs: the phone fit, the still frame, the wind tunnel, the airflow,
 * the inspection camera and the benchmark.
 */

/** The phone layout, as the CSS (`max-width: 760px`). */
export const PHONE_MAX = 760;
/** The inspection camera moves from here up. */
export const INSPECT_MIN = 761;
/** The car launches on load only while the page is this close to the top. */
export const LAUNCH_BELOW = 80;

/**
 * How wide the car shows, as `sizes` (race.module.css): at rest it is two
 * thirds of the lane, `min(59vw, 91svh)` wide (about 40vw; 62vw on the
 * phone). The first paint asks for that, the light file. Once the camera
 * comes close (a zoom of 1.49, and the inspection's 1.46 over it; 1.25 on the
 * phone) the same car needs about twice as many pixels, so the stage asks
 * again with `near` after the first scroll. The files are 500, 640, 760 and
 * 960 px wide (scripts/n1-images.ts): a phone at a density of 2 or 3 paints
 * the 500 or the 760 first, the bytes that hold the home's LCP, and the
 * sharper one comes later, when the page is idle.
 */
export const CAR_SIZES = {
  rest: "(max-width: 760px) 62vw, 40vw",
  near: "(max-width: 760px) 78vw, 82vw",
} as const;

/* ── the car fitted on the phone ───────────────────────────────────────── */

export type PhoneFit = { y: number; scale: number };
export const NO_FIT: PhoneFit = { y: 0, scale: 1 };

/**
 * On the phone the car sits between the supporting line and the actions: as
 * big as the gap (less 22 px), at most 94% of the screen, never under 124 px,
 * centred in it (the prototype's `fitHero`). The prototype wrote the lane's
 * size and top; here the same result is a translation and a scale over the
 * lane the CSS already placed, so fitting it never moves the layout.
 * Positions are in the opening's coordinates (the top of the art).
 */
export function phoneFit({
  vw,
  leadBottom,
  actionsTop,
  laneCenter,
  laneSize,
}: {
  vw: number;
  leadBottom: number;
  actionsTop: number;
  /** Where the CSS put the lane's centre, and its side. */
  laneCenter: number;
  laneSize: number;
}): PhoneFit {
  if (vw > PHONE_MAX || laneSize <= 0) return NO_FIT;
  const size = Math.min(vw * 0.94, Math.max(124, actionsTop - leadBottom - 22));
  return { y: (actionsTop + leadBottom) / 2 - laneCenter, scale: size / laneSize };
}

/* ── the frame ─────────────────────────────────────────────────────────── */

export type RaceInput = HeroInput & { fit: PhoneFit };

/** Rounded for the style strings: the same frame writes the same string. */
const r = (value: number, digits = 3) => Number(value.toFixed(digits));

export type RaceStyles = {
  lane: string;
  ground: string;
  car: string;
  flowOpacity: number;
  flow: string;
  tag: number;
  copy: string;
  shade: number;
  detailing: boolean;
};

/** What the page writes for a frame of the camera. */
export function raceStyles(frame: HeroFrame, fit: PhoneFit): RaceStyles {
  return {
    lane: `translate3d(calc(-50% + ${r(frame.x, 2)}px), calc(-50% + ${r(frame.y + fit.y, 2)}px), 0) rotate(${r(frame.angle)}deg) scale(${r(frame.zoom * fit.scale, 4)})`,
    ground: `translate3d(0, ${r(frame.ground)}%, 0)`,
    car: `translate3d(0, ${r(frame.car)}%, 0)`,
    flowOpacity: r(frame.flow),
    flow: `translateY(${r(frame.flowShift)}%)`,
    tag: r(frame.focusTag),
    copy: frame.copy ? `translate3d(0, ${r(frame.copy)}%, 0)` : "",
    shade: r(frame.shade),
    detailing: frame.detailing,
  };
}

/** The camera at a scroll position (`null` once the race is off the screen). */
export function raceFrame(input: RaceInput): RaceStyles | null {
  if (!heroInView(input)) return null;
  return raceStyles(heroFrame(input), input.fit);
}

/**
 * The still frame, with reduced motion: the grid as the first paint shows it
 * (32°, 22° from 761 to 930 px, 39° on the phone), the car parked, no
 * airflow, no label, no inspection, at any scroll position.
 */
export function restFrame(input: Pick<RaceInput, "vh" | "vw" | "mobile" | "wind" | "fit">): RaceStyles {
  const frame = heroFrame({
    ...input,
    first: { top: 0, height: input.vh },
    second: { top: input.vh, height: input.vh },
    project: { top: 3 * input.vh, height: input.vh },
    panX: 0,
    panY: 0,
  });
  return raceStyles(frame, input.fit);
}

/* ── the dial ──────────────────────────────────────────────────────────── */

/** The dial at rest: "080", the bars of 80 km/h, no trails. */
export const restDial = (): Pick<SpeedFrame, "dial" | "lit" | "trails" | "moving"> => ({
  dial: String(IDLE_KMH).padStart(3, "0"),
  lit: Math.min(REV_BARS, Math.round(IDLE_KMH / 23)),
  trails: 0,
  moving: false,
});

/** One frame of the dial; with reduced motion it rests at 080 whatever the scroll does. */
export function dialFrame(previous: Speed, y: number, now: number, reduced: boolean): SpeedFrame {
  if (reduced) return { ...restDial(), speed: { ...previous, velocity: 0, current: IDLE_KMH, y, at: now } };
  return speedFrame(previous, y, now);
}

/* ── the wind tunnel ───────────────────────────────────────────────────── */

export const WIND = { min: 40, max: 360, step: 5, initial: 180 } as const;

/** A value of the control, on its steps and inside its limits. */
export const windValue = (kmh: number) =>
  clamp(Math.round(kmh / WIND.step) * WIND.step, WIND.min, WIND.max);

/** How the airflow follows the wind: a lap of the dashes, the stroke, the filled part of the track (%). */
export function windStyle(kmh: number) {
  const wind = windValue(kmh);
  return {
    duration: `${(222 / wind).toFixed(2)}s`,
    stroke: r(0.42 + wind / 400),
    fill: r(((wind - WIND.min) / (WIND.max - WIND.min)) * 100, 2),
  };
}

/* ── the airflow ───────────────────────────────────────────────────────── */

export type FlowPath = { d: string; stroke: string; opacity: number; dash: string; delay: string };

/** The lines of air around the car, 16 on each side (the prototype's, drawn once on the server). */
export function flowPaths(): FlowPath[] {
  const paths: FlowPath[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const x = side * (16 + i * 11);
      const out = r(side * (132 + i * 6.5), 2);
      paths.push({
        d: `M${x} -670 C${x} -450 ${out} -410 ${out} -300 S${r(side * (89 + 8.2 * i), 2)} -150 ${r(side * (108 + 7.4 * i), 2)} -20 S${out} 124 ${out} 249 Q${out} 407 ${x} 625`,
        stroke: i % 5 === 0 ? "#ff753a" : "#81efdc",
        opacity: i % 3 === 0 ? 0.88 : 0.38,
        dash: `${40 + (i % 5) * 21} ${340 - (i % 5) * 21}`,
        delay: `${r(-0.132 * i)}s`,
      });
    }
  }
  return paths;
}

/* ── the benchmark ─────────────────────────────────────────────────────── */

/**
 * The inbox of Imobitech's CRM, before and after the rewrite, in ms, on the
 * same test dataset (200,000 conversations, 2.44 million messages).
 */
export const BENCH = [
  { key: "awaiting", before: 2419, after: 18.8 },
  { key: "unread", before: 3159, after: 145 },
  { key: "wait", before: 3416, after: 0.2 },
] as const;
export type BenchKey = (typeof BENCH)[number]["key"];

/** "2.419 ms" in Portuguese, "2,419 ms" in English. */
export function formatMs(value: number, locale: string, unit = "ms"): string {
  return `${new Intl.NumberFormat(locale === "pt-BR" ? "pt-BR" : "en-US").format(value)} ${unit}`;
}

/** How much of the bar is left after the rewrite (the bar of the "after"). */
export const benchRatio = (before: number, after: number) => clamp(after / Math.max(before, Number.EPSILON));

/**
 * The inspection camera on the car, one place per operation (the prototype's,
 * from 761 px up while the engineering lap is close): the first one is the
 * whole car.
 */
export const INSPECTIONS = [
  "none",
  "translate(-4%, 30%) rotate(20deg) scale(1.46)",
  "translate(6%, -22%) rotate(-14deg) scale(1.37)",
] as const;
