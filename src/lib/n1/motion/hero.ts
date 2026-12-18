import { clamp, ease, type Box } from "./math";

/**
 * The race at the start of the home (docs/design/fundamentos.md, "N1"): the
 * camera over the track, the car and its airflow, as pure functions of the
 * boxes of three sections. Scrolling back to a position paints the frame that
 * position painted on the way down.
 */

export type HeroInput = {
  /** Viewport height and width, in px. */
  vh: number;
  vw: number;
  /** The phone layout (up to 760 px wide). */
  mobile: boolean;
  /** The opening lap (`#start`), the engineering lap and the projects section. */
  first: Box;
  second: Box;
  project: Box;
  /** The pointer's offset from the centre, -1 to 1 on each axis (0 without a fine pointer). */
  panX: number;
  panY: number;
  /** The wind of the airflow control, in km/h (40–360). */
  wind: number;
};

export type HeroFrame = {
  /** How far the opening has scrolled, 0–3 (the ground follows it). */
  p: number;
  /** The camera turning from the grid to over the car, 0–1. */
  turn: number;
  /** The close look at the car during the engineering lap, 0–1. */
  detail: number;
  /** The car leaving as the projects come in, 0–1. */
  exit: number;
  /** The track's rotation (deg), offset (px) and zoom. */
  angle: number;
  x: number;
  y: number;
  zoom: number;
  /** The car down the track, in % of its own height. */
  car: number;
  /** The ground, in % of its height. */
  ground: number;
  /** The airflow's opacity and offset (%). */
  flow: number;
  flowShift: number;
  /** The label that points at the car. */
  focusTag: number;
  /** The opening text rising, in % (0 on the phone). */
  copy: number;
  /** The darkening over the track (1 is the full shade). */
  shade: number;
  /** The car is under the magnifier (the parts are named). */
  detailing: boolean;
};

/** Whether the race is on screen at all: from the top of the page until the projects have covered it. */
export const heroInView = ({ vh, first, project }: Pick<HeroInput, "vh" | "first" | "project">) =>
  project.top > -100 && first.top <= vh;

export function heroFrame(input: HeroInput): HeroFrame {
  const { vh, vw, mobile, first, second, project, panX, panY, wind } = input;
  const scrolled = -first.top / Math.max(1, first.height);
  const p = clamp(scrolled, 0, 3);
  const turn = ease((scrolled - 0.02) / 0.92);
  const detail = ease(-second.top / Math.max(1, second.height));
  const exit = ease((vh - project.top) / (vh * 0.94));
  const pan = 1 - turn;
  const base = mobile ? 39 : vw <= 930 ? 22 : 32;
  return {
    p,
    turn,
    detail,
    exit,
    angle: base * pan - detail * (mobile ? 36 : 14) + exit * 28,
    x: panX * pan * (mobile ? 0 : 12),
    y: panY * pan * 8,
    zoom: mobile ? 1 + turn * 0.01 + detail * 0.24 : 1 + turn * 0.21 + detail * 0.28,
    car: (mobile ? 31 * turn + 4 * detail : 7 * turn - 18 * detail) - exit * 148,
    ground: Math.min(2.8, p) * 4.8,
    flow: turn * (1 - detail) * (0.53 + wind / 900),
    flowShift: mobile ? 25 * turn : 5 * turn,
    focusTag: mobile ? 0 : turn * (1 - detail) * 0.93,
    copy: mobile ? 0 : -8 * turn,
    shade: mobile ? 1 - 0.74 * turn : 1,
    detailing: detail > 0.57 && exit < 0.64,
  };
}

/** The frame with reduced motion: the grid as the first paint shows it, nothing moves. */
export function stillHeroFrame(): HeroFrame {
  return {
    p: 0,
    turn: 0,
    detail: 0,
    exit: 0,
    angle: 0,
    x: 0,
    y: 0,
    zoom: 1,
    car: 0,
    ground: 0,
    flow: 0,
    flowShift: 0,
    focusTag: 0,
    copy: 0,
    shade: 1,
    detailing: false,
  };
}

/** The CSS transforms of a frame, as the prototype wrote them. */
export function heroTransforms(frame: HeroFrame) {
  return {
    lane: `translate3d(calc(-50% + ${frame.x}px), calc(-50% + ${frame.y}px), 0) rotate(${frame.angle}deg) scale(${frame.zoom})`,
    ground: `translate3d(0, ${frame.ground}%, 0)`,
    car: `translate3d(0, ${frame.car}%, 0)`,
    flow: `translateY(${frame.flowShift}%)`,
    copy: frame.copy ? `translate3d(0, ${frame.copy}%, 0)` : "",
  };
}
