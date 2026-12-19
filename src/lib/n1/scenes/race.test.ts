import { describe, expect, it } from "vitest";
import { heroFrame, type HeroInput } from "@/lib/n1/motion/hero";
import { launched, MAX_KMH, restingSpeed, type Speed } from "@/lib/n1/motion/speed";
import {
  BENCH,
  benchRatio,
  dialFrame,
  flowPaths,
  formatMs,
  NO_FIT,
  phoneFit,
  raceFrame,
  restDial,
  restFrame,
  windStyle,
  windValue,
  WIND,
  type RaceInput,
} from "./race";

/** The home at 1440×900 as the prototype measured it: the three laps one screen each, the projects at 2700. */
const desktop = (y: number, more: Partial<HeroInput> = {}): RaceInput => ({
  vh: 900,
  vw: 1440,
  mobile: false,
  first: { top: -y, height: 900 },
  second: { top: 900 - y, height: 900 },
  project: { top: 2700 - y, height: 1200 },
  panX: 0,
  panY: 0,
  wind: WIND.initial,
  fit: NO_FIT,
  ...more,
});

/** At 390×844: the opening and engineering 844 px, performance 897 (the prototype's numbers). */
const PHONE_FIT = phoneFit({ vw: 390, leadBottom: 303, actionsTop: 713, laneCenter: 506, laneSize: 366.6 });
const phone = (y: number): RaceInput => ({
  vh: 844,
  vw: 390,
  mobile: true,
  first: { top: -y, height: 844 },
  second: { top: 844 - y, height: 844 },
  project: { top: 2585 - y, height: 1500 },
  panX: 0,
  panY: 0,
  wind: WIND.initial,
  fit: PHONE_FIT,
});

describe("the camera of the race, at the prototype's reference points", () => {
  it("1440×900: 32° on the grid, 0° and 1.21 leaving the opening, −14° and 1.49 at engineering, +28° as the projects come", () => {
    const grid = heroFrame(desktop(0));
    expect([grid.angle, grid.zoom, grid.car]).toEqual([32, 1, 0]);
    const turned = heroFrame(desktop(846));
    expect(turned.angle).toBeCloseTo(0, 5);
    expect(turned.zoom).toBeCloseTo(1.21, 5);
    const close = heroFrame(desktop(1800));
    expect(close.angle).toBeCloseTo(-14, 5);
    expect(close.zoom).toBeCloseTo(1.49, 5);
    const leaving = heroFrame(desktop(2646));
    expect(leaving.angle).toBeCloseTo(-14 + 28, 5);
    // The car has left the scene: 148% of its own height up, on top of the close look.
    expect(leaving.car).toBeCloseTo(7 - 18 - 148, 5);
    expect(leaving.flow).toBe(0);
  });

  it("writes the prototype's transforms, rounded the same way going down and coming back", () => {
    expect(raceFrame(desktop(0))).toMatchObject({
      lane: "translate3d(calc(-50% + 0px), calc(-50% + 0px), 0) rotate(32deg) scale(1)",
      ground: "translate3d(0, 0%, 0)",
      car: "translate3d(0, 0%, 0)",
      flowOpacity: 0,
      tag: 0,
      copy: "",
      shade: 1,
      detailing: false,
    });
    const halfway = raceFrame(desktop(450))!;
    expect(halfway.copy).toMatch(/^translate3d\(0, -\d/);
    expect(halfway.flowOpacity).toBeGreaterThan(0);
    const positions = Array.from({ length: 70 }, (_, i) => i * 41);
    const down = positions.map((y) => raceFrame(desktop(y)));
    const up = [...positions].reverse().map((y) => raceFrame(desktop(y)));
    expect(up.reverse()).toEqual(down);
  });

  it("paints nothing once the projects cover the race", () => {
    expect(raceFrame(desktop(2700 + 120))).toBeNull();
    expect(raceFrame(desktop(2700 - 50))).not.toBeNull();
  });

  it("the pointer moves the camera on the grid only, and never on the phone", () => {
    const panned = raceFrame(desktop(0, { panX: 1, panY: -1 }))!;
    expect(panned.lane).toBe("translate3d(calc(-50% + 12px), calc(-50% + -8px), 0) rotate(32deg) scale(1)");
    const turned = raceFrame(desktop(846, { panX: 1, panY: 1 }))!;
    expect(turned.lane).toMatch(/^translate3d\(calc\(-50% \+ 0px\), calc\(-50% \+ 0px\)/);
    expect(heroFrame({ ...phone(0), panX: 1 }).x).toBe(0);
  });

  it("390×844: 39°, and the car fitted between the supporting line and the actions", () => {
    // The prototype put the lane at 508 px, 366.6 px wide; the CSS puts it at 506.
    expect(PHONE_FIT.y).toBeCloseTo(2, 5);
    expect(PHONE_FIT.scale).toBeCloseTo(1, 5);
    const grid = raceFrame(phone(0))!;
    expect(grid.lane).toBe("translate3d(calc(-50% + 0px), calc(-50% + 2px), 0) rotate(39deg) scale(1)");
    expect(grid.copy).toBe("");
    expect(grid.tag).toBe(0);
    const close = heroFrame(phone(844 * 2));
    expect(close.angle).toBeCloseTo(-36, 5);
    expect(heroFrame(phone(844)).shade).toBeCloseTo(0.26, 5);
  });

  it("fits a short phone by the gap, never under 124 px, never wider than 94% of the screen", () => {
    const short = phoneFit({ vw: 320, leadBottom: 260, actionsTop: 470, laneCenter: 365, laneSize: 180 });
    expect(short.scale * 180).toBeCloseTo(470 - 260 - 22, 5);
    expect(short.y).toBeCloseTo(365 - 365, 5);
    const tiny = phoneFit({ vw: 320, leadBottom: 300, actionsTop: 380, laneCenter: 340, laneSize: 200 });
    expect(tiny.scale * 200).toBe(124);
    const tall = phoneFit({ vw: 390, leadBottom: 200, actionsTop: 900, laneCenter: 500, laneSize: 366.6 });
    expect(tall.scale * 366.6).toBeCloseTo(390 * 0.94, 5);
    expect(phoneFit({ vw: 761, leadBottom: 0, actionsTop: 900, laneCenter: 0, laneSize: 500 })).toBe(NO_FIT);
  });

  it("with reduced motion, the still frame of the grid at any scroll", () => {
    const still = restFrame({ vh: 900, vw: 1440, mobile: false, wind: WIND.initial, fit: NO_FIT });
    expect(still).toEqual(raceFrame(desktop(0)));
    expect(restFrame({ vh: 900, vw: 900, mobile: false, wind: WIND.initial, fit: NO_FIT }).lane).toContain("rotate(22deg)");
    expect(restFrame({ vh: 844, vw: 390, mobile: true, wind: WIND.initial, fit: PHONE_FIT }).lane).toContain("rotate(39deg)");
  });
});

describe("the dial", () => {
  /** Frames at `hz` for `ms`, scrolling `pxPerFrame` each frame. */
  const run = (hz: number, ms: number, pxPerFrame: (t: number) => number, start: Speed = restingSpeed(0, 0)) => {
    const dt = 1000 / hz;
    let speed = start;
    let y = 0;
    let peak = 0;
    let settledAt = Infinity;
    for (let t = dt; t <= ms; t += dt) {
      y += pxPerFrame(t) * (dt / (1000 / 60));
      const frame = dialFrame(speed, y, t, false);
      speed = frame.speed;
      peak = Math.max(peak, Number(frame.dial));
      if (!frame.moving && settledAt === Infinity) settledAt = t;
      if (frame.moving) settledAt = Infinity;
    }
    return { peak, settledAt, speed };
  };

  it("settles in the same time at 60 and 120 Hz", () => {
    const scroll = (t: number) => (t < 400 ? 40 : 0);
    const at60 = run(60, 4000, scroll);
    const at120 = run(120, 4000, scroll);
    expect(at60.peak).toBeGreaterThan(200);
    expect(Math.abs(at60.peak - at120.peak)).toBeLessThanOrEqual(3);
    expect(Math.abs(at60.settledAt - at120.settledAt)).toBeLessThanOrEqual(1000 / 30);
  });

  it("stops at 327 however fast the page scrolls, and comes back to 080", () => {
    const fast = run(60, 1500, () => 4000);
    expect(fast.peak).toBe(MAX_KMH);
    const after = run(60, 4000, () => 0, fast.speed);
    const frame = dialFrame(after.speed, after.speed.y, 4000 + 1500 + 16, false);
    expect(frame.dial).toBe("080");
    // A launch while scrolling fast never passes the ceiling either.
    expect(run(60, 1500, () => 4000, launched(restingSpeed(0, 0), 0)).peak).toBe(MAX_KMH);
  });

  it("rests at 080 with reduced motion, scrolling or launched", () => {
    const frame = dialFrame(launched(restingSpeed(0, 0), 0), 5000, 16, true);
    expect(frame.dial).toBe("080");
    expect(frame.lit).toBe(restDial().lit);
    expect(frame.trails).toBe(0);
    expect(frame.moving).toBe(false);
  });

  it("takes a jump of more than a screen (an anchor) for a teleport, not for speed", () => {
    const jumped = dialFrame(restingSpeed(0, 0), 1800, 16, false, 900);
    expect(jumped.dial).toBe("080");
    expect(jumped.moving).toBe(false);
    expect(dialFrame(restingSpeed(0, 0), 400, 16, false, 900).moving).toBe(true);
  });

  it("always shows three digits", () => {
    expect(restDial().dial).toBe("080");
    for (let t = 16; t < 2000; t += 16) {
      expect(dialFrame(restingSpeed(0, 0), t * 30, t, false).dial).toMatch(/^\d{3}$/);
    }
  });
});

describe("the wind tunnel", () => {
  it("runs from 40 to 360 km/h in steps of 5, starting at 180", () => {
    expect(WIND).toEqual({ min: 40, max: 360, step: 5, initial: 180 });
    expect(windValue(12)).toBe(40);
    expect(windValue(999)).toBe(360);
    expect(windValue(183)).toBe(185);
  });

  it("makes the airflow faster and thicker with more wind", () => {
    const slow = windStyle(40);
    const start = windStyle(180);
    const fast = windStyle(360);
    expect(start).toEqual({ duration: "1.23s", stroke: 0.87, fill: 43.75 });
    expect(parseFloat(fast.duration)).toBeLessThan(parseFloat(start.duration));
    expect(fast.stroke).toBeGreaterThan(start.stroke);
    expect([slow.fill, fast.fill]).toEqual([0, 100]);
  });

  it("draws the prototype's 32 lines of air", () => {
    const paths = flowPaths();
    expect(paths).toHaveLength(32);
    expect(paths[0]).toEqual({
      d: "M-16 -670 C-16 -450 -132 -410 -132 -300 S-89 -150 -108 -20 S-132 124 -132 249 Q-132 407 -16 625",
      stroke: "#ff753a",
      opacity: 0.88,
      dash: "40 340",
      delay: "0s",
    });
    expect(paths.filter((p) => p.stroke === "#ff753a")).toHaveLength(8);
  });
});

describe("the benchmark", () => {
  it("formats the numbers in the language of the page", () => {
    const [awaiting, unread, wait] = BENCH;
    expect(`${formatMs(awaiting.before, "pt-BR")} → ${formatMs(awaiting.after, "pt-BR")}`).toBe("2.419 ms → 18,8 ms");
    expect(`${formatMs(awaiting.before, "en")} → ${formatMs(awaiting.after, "en")}`).toBe("2,419 ms → 18.8 ms");
    expect(`${formatMs(unread.before, "pt-BR")} → ${formatMs(unread.after, "pt-BR")}`).toBe("3.159 ms → 145 ms");
    expect(`${formatMs(wait.before, "pt-BR")} → ${formatMs(wait.after, "pt-BR")}`).toBe("3.416 ms → 0,2 ms");
    expect(formatMs(wait.after, "en")).toBe("0.2 ms");
  });

  it("shrinks the bar to the measured share", () => {
    expect(benchRatio(2419, 18.8)).toBeCloseTo(0.00777, 5);
    expect(benchRatio(3416, 0.2)).toBeGreaterThan(0);
    expect(benchRatio(10, 20)).toBe(1);
  });
});
