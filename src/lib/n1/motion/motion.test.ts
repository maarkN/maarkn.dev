import { describe, expect, it } from "vitest";
import { heroFrame, heroInView, heroTransforms, stillHeroFrame, type HeroInput } from "./hero";
import { currentItem, isScrolled, readingProgress } from "./masthead";
import { approach, clamp, ease, lerp, smoothing, viewportProgress } from "./math";
import { IDLE_KMH, launched, restingSpeed, speedFrame } from "./speed";

describe("the arithmetic", () => {
  it("clamps, interpolates and eases as the prototype", () => {
    expect(clamp(-1)).toBe(0);
    expect(clamp(2)).toBe(1);
    expect(clamp(5, 0, 3)).toBe(3);
    expect(lerp(10, 20, 0.25)).toBe(12.5);
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBe(0.5);
    expect(ease(0.25)).toBeCloseTo(0.15625);
    expect(ease(-3)).toBe(0);
    expect(ease(7)).toBe(1);
  });

  it("measures an element's way through the viewport", () => {
    expect(viewportProgress({ top: 900, height: 600 }, 900)).toBe(0);
    expect(viewportProgress({ top: -600, height: 600 }, 900)).toBe(1);
    expect(viewportProgress({ top: 150, height: 600 }, 900)).toBe(0.5);
  });

  it("smooths to the same place in the same time at 60 and 120 Hz", () => {
    const settle = (hz: number) => {
      const dt = 1000 / hz;
      let value = 80;
      let time = 0;
      while (Math.abs(value - 200) > 0.5) {
        value = approach(value, 200, 0.21, dt);
        time += dt;
      }
      return time;
    };
    expect(Math.abs(settle(60) - settle(120))).toBeLessThanOrEqual(1000 / 60);
    // One 60 Hz frame is the prototype's step; two 120 Hz frames cover the same.
    expect(approach(0, 100, 0.21, 1000 / 60)).toBeCloseTo(21);
    expect(approach(approach(0, 100, 0.21, 1000 / 120), 100, 0.21, 1000 / 120)).toBeCloseTo(21);
    expect(smoothing(85, 85)).toBeCloseTo(1 - Math.exp(-1));
  });
});

/** The home at 1440×900, as the prototype measured it: three sections of one screen each. */
function layout(scrollY: number, overrides: Partial<HeroInput> = {}): HeroInput {
  return {
    vh: 900,
    vw: 1440,
    mobile: false,
    first: { top: -scrollY, height: 900 },
    second: { top: 900 - scrollY, height: 900 },
    project: { top: 2700 - scrollY, height: 1200 },
    panX: 0,
    panY: 0,
    wind: 220,
    ...overrides,
  };
}

describe("the race", () => {
  it("paints the same frame at the same scroll, going down or coming back", () => {
    const positions = Array.from({ length: 60 }, (_, i) => i * 47);
    const down = positions.map((y) => heroFrame(layout(y)));
    const up = [...positions].reverse().map((y) => heroFrame(layout(y)));
    expect(up.reverse()).toEqual(down);
  });

  it("turns over the first screen, looks closer over the second, and leaves as the projects come", () => {
    const start = heroFrame(layout(0));
    expect(start.turn).toBe(0);
    expect(start.angle).toBe(32);
    expect(start.zoom).toBe(1);
    const turned = heroFrame(layout(846));
    expect(turned.turn).toBeCloseTo(1, 5);
    expect(turned.detail).toBe(0);
    const close = heroFrame(layout(1800));
    expect(close.detail).toBe(1);
    expect(close.detailing).toBe(true);
    const gone = heroFrame(layout(2646));
    expect(gone.exit).toBeCloseTo(1, 5);
    expect(gone.car).toBeCloseTo(7 - 18 - 148, 5);
    expect(gone.detailing).toBe(false);
  });

  it("follows the narrow layouts of the prototype", () => {
    expect(heroFrame(layout(0, { vw: 900 })).angle).toBe(22);
    const phone = heroFrame(layout(0, { vw: 390, vh: 844, mobile: true, panX: 1 }));
    expect(phone.angle).toBe(39);
    expect(phone.x).toBe(0);
    expect(phone.copy).toBe(0);
    expect(phone.focusTag).toBe(0);
    expect(heroTransforms(phone).copy).toBe("");
  });

  it("is on screen from the top until the projects cover it", () => {
    expect(heroInView(layout(0))).toBe(true);
    expect(heroInView(layout(2700 + 120))).toBe(false);
    expect(stillHeroFrame().turn).toBe(0);
  });

  it("writes the transforms the prototype wrote", () => {
    const { lane, ground, car } = heroTransforms(heroFrame(layout(0, { panX: 0.5, panY: -1 })));
    expect(lane).toBe("translate3d(calc(-50% + 6px), calc(-50% + -8px), 0) rotate(32deg) scale(1)");
    expect(ground).toBe("translate3d(0, 0%, 0)");
    expect(car).toBe("translate3d(0, 0%, 0)");
  });
});

describe("the speed dial", () => {
  it("rests at 080 and asks for no frame", () => {
    const frame = speedFrame(restingSpeed(0, 10_000), 0, 10_016);
    expect(frame.dial).toBe("080");
    expect(frame.moving).toBe(false);
    expect(frame.lit).toBe(Math.round(IDLE_KMH / 23));
  });

  it("climbs while the car launches and settles back, at any frame rate", () => {
    const run = (hz: number) => {
      const dt = 1000 / hz;
      let speed = launched(restingSpeed(0, 0), 0);
      let peak = 0;
      let time = 0;
      let frame;
      do {
        time += dt;
        frame = speedFrame(speed, 0, time);
        speed = frame.speed;
        peak = Math.max(peak, Number(frame.dial));
      } while (frame.moving && time < 5000);
      return { peak, time };
    };
    const at60 = run(60);
    const at120 = run(120);
    expect(at60.peak).toBeGreaterThan(180);
    expect(Math.abs(at60.peak - at120.peak)).toBeLessThanOrEqual(2);
    expect(Math.abs(at60.time - at120.time)).toBeLessThan(80);
  });

  it("reads the scroll's speed", () => {
    const frame = speedFrame(restingSpeed(0, 0), 400, 16);
    expect(frame.speed.velocity).toBeGreaterThan(0);
    expect(frame.moving).toBe(true);
  });
});

describe("the top", () => {
  it("turns solid past 48 px and fills the reading line", () => {
    expect(isScrolled(48)).toBe(false);
    expect(isScrolled(49)).toBe(true);
    expect(readingProgress(0, 800, 900)).toBe(0);
    expect(readingProgress(500, 1900, 900)).toBe(0.5);
    expect(readingProgress(1000, 1900, 900)).toBe(1);
  });

  it("marks the last section past the reading line, and none at the contact", () => {
    // engineering, projects, method, career, about
    const tops = [-200, 500, 1200, 2000, 3000];
    expect(currentItem(tops, 4000, 900)).toBe(0);
    expect(currentItem([-900, -100, 1200, 2000, 3000], 4000, 900)).toBe(1);
    // The talk follows the projects without an item: they stay current.
    expect(currentItem([-3000, -1500, 600, 2000, 3000], 4000, 900)).toBe(1);
    expect(currentItem([500, 900, 1200, 2000, 3000], 4000, 900)).toBe(-1);
    expect(currentItem([-5000, -4000, -3000, -2000, -900], 400, 900)).toBe(-1);
  });
});
