/**
 * The projection in motion: downloaded only when it may run (stage.tsx), it
 * puts a canvas behind the home and, every frame the runtime asks for, finds
 * the form and the place the sections declare, catches up with them and draws.
 * Everything it decides is in src/lib/projection; this file is the part that
 * touches the page.
 */
import { approach, chase, follow, target, tooSlow, type Rect, type Shown, type Station } from "@/lib/projection/choreography";
import { formPoints, STRIDE, type FormKey } from "@/lib/projection/forms";
import { createRenderer, type Look, type Rgb } from "@/lib/projection/renderer";

/** docs/design/projecao.md: at most 6,800 points on the desktop and 3,200 on a phone. */
const POINTS = { desktop: 6800, phone: 3200 };
/** Forms that keep still: the globe's routes are drawn over it, on the still image's projection. */
const STEADY: ReadonlySet<FormKey> = new Set(["globe"]);

export type Projection = {
  /** One frame; the place drawn, or `null` when nothing is on screen. */
  frame(now: number, dt: number, scroll: { y: number; speed: number }): Rect | null;
  /** The reading zones of the frame, given by the runtime. */
  setZones(zones: readonly Rect[]): void;
  setPointer(x: number, y: number, active: boolean): void;
  refresh(): void;
  stop(): void;
};

type Declared = { form: FormKey; section: HTMLElement; slot: HTMLElement; at: number };

/** The stations the page declares: each slot's forms, in reading order. */
function declared(main: HTMLElement): Declared[] {
  return [...main.querySelectorAll<HTMLElement>("[data-projection-slot]")].flatMap((slot) => {
    const section = slot.closest<HTMLElement>("section") ?? slot;
    const forms = (slot.querySelector<SVGElement>("[data-form]")?.dataset.form ?? "").split(" ").filter(Boolean) as FormKey[];
    return forms.map((form, i) => ({ form, section, slot, at: i / forms.length }));
  });
}

const hex = (value: string): Rgb => {
  const v = value.trim().replace("#", "");
  const n = parseInt(v.length === 3 ? [...v].map((c) => c + c).join("") : v.slice(0, 6), 16);
  return Number.isNaN(n) ? [1, 1, 1] : [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** The theme's beams, and whether the page is light (points then lie over it, never add up). */
function lookOf(element: HTMLElement): Look {
  const style = getComputedStyle(element);
  const read = (name: string) => hex(style.getPropertyValue(name));
  const bg = read("--bg");
  const light = 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2] > 0.5;
  return { colors: [read("--beam"), read("--beam-2"), read("--beam-3")], additive: !light };
}

const boxOf = (element: Element): Rect => {
  const r = element.getBoundingClientRect();
  return { x: r.left, y: r.top, width: r.width, height: r.height };
};

/**
 * The projection on `root` (the stage), or `null` without WebGL. `onFail`
 * says it gave up during the visit: a second loss of the context, frames too
 * slow, or an error; the canvas is gone by then.
 */
export function startProjection(root: HTMLElement, onFail: (why: string) => void): Projection | null {
  const main = root.closest("main") ?? document.body;
  const canvas = document.createElement("canvas");
  root.prepend(canvas);
  let failed = false;
  const fail = (why: string) => {
    if (failed) return;
    failed = true;
    stop();
    onFail(why);
  };
  const created = createRenderer(canvas, { onFail: () => fail("context") });
  if (!created) {
    canvas.remove();
    return null;
  }
  const renderer = created;

  const phone = window.matchMedia("(max-width: 979.98px), (pointer: coarse)").matches;
  const count = phone ? POINTS.phone : POINTS.desktop;
  const cache = new Map<FormKey, Float32Array>();
  const points = (form: FormKey) => {
    let p = cache.get(form);
    if (!p) cache.set(form, (p = formPoints(form, count)));
    return p;
  };
  const held = new Float32Array(count * STRIDE);
  const pointsOf = (key: Shown["a"]) => (key === "held" ? held : points(key));

  let stations: Declared[] = [];
  let tops: number[] = [];
  const measureTops = () => {
    stations = declared(main);
    const y = window.scrollY;
    tops = stations.map(({ section, at }) => {
      const r = section.getBoundingClientRect();
      return r.top + y + r.height * at;
    });
  };

  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2);
    renderer.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, ratio);
  };
  const refresh = () => {
    measureTops();
    resize();
    renderer.setLook(lookOf(main));
  };
  refresh();
  const themes = new MutationObserver(() => renderer.setLook(lookOf(main)));
  themes.observe(document.documentElement, { attributes: true, attributeFilter: ["data-site-theme"] });
  const sizes = new ResizeObserver(refresh);
  sizes.observe(main);

  let shown: Shown | null = null;
  let place: Rect | null = null;
  let zones: readonly Rect[] = [];
  const pointer = { x: 0, y: 0, strength: 0, active: false };
  let agitation = 0;
  let opacity = 0;
  const gaps: number[] = [];
  let lastDrawn = 0;
  let checked = false;

  function frame(now: number, dt: number, scroll: { y: number; speed: number }): Rect | null {
    if (failed || stations.length === 0) return null;
    try {
      const view = { width: window.innerWidth, height: window.innerHeight };
      const list: Station[] = stations.map(({ form }, i) => ({ form, top: tops[i]! - scroll.y }));
      const wanted = target(list, view.height * 0.4, view.height * 0.5, (i) => boxOf(stations[i]!.slot));
      if (!shown) shown = { a: wanted.from, b: wanted.to, mix: wanted.mix };
      const before = shown;
      const next = follow(shown, wanted, dt);
      if (next.hold) {
        const [a, b] = [pointsOf(before.a), pointsOf(before.b)];
        for (let i = 0; i < held.length; i++) held[i] = a[i]! + (b[i]! - a[i]!) * before.mix;
      }
      shown = next.shown;
      if (shown.a !== before.a || shown.b !== before.b || next.hold || !lastDrawn) {
        renderer.setPoints(pointsOf(shown.a), pointsOf(shown.b));
      }
      // The form that dominates, on the stage: only when it changes.
      const showing = shown.mix < 0.5 ? shown.a : shown.b;
      if (showing !== "held" && root.dataset.form !== showing) root.dataset.form = showing;
      place = chase(place, wanted.rect, dt);

      const visible =
        place.y + place.height * 1.2 > 0 && place.y - place.height * 0.2 < view.height && place.x + place.width > 0 && place.x < view.width;
      agitation = Math.max(Math.min(1, Math.abs(scroll.speed) / 4000), agitation * (1 - approach(dt, 0.35)));
      pointer.strength += ((pointer.active ? 1 : 0) - pointer.strength) * approach(dt, 0.2);
      opacity = Math.min(1, opacity + dt / 0.7);

      const steady = (key: Shown["a"]) => (key !== "held" && STEADY.has(key) ? 0 : 1);
      const sway = steady(shown.a) + (steady(shown.b) - steady(shown.a)) * shown.mix;
      const t = now / 1000;
      renderer.draw({
        rect: place,
        mix: shown.mix,
        time: t,
        yaw: Math.sin(t * 0.23) * 0.4 * sway,
        pitch: Math.sin(t * 0.17) * 0.12 * sway,
        pointer: { x: pointer.x, y: pointer.y, strength: pointer.strength },
        agitation,
        sweep: ((t / 7) % 1) * 1.4 - 0.2,
        zones,
        opacity: visible ? opacity : 0,
      });

      // The first frames on screen say whether this device keeps up.
      if (visible && !checked) {
        if (lastDrawn) gaps.push(now - lastDrawn);
        if (gaps.length >= 40) {
          checked = true;
          if (tooSlow(gaps)) fail("slow");
        }
      }
      lastDrawn = now;
      return visible ? place : null;
    } catch {
      fail("error");
      return null;
    }
  }

  function stop() {
    themes.disconnect();
    sizes.disconnect();
    renderer.destroy();
    canvas.remove();
  }

  return {
    frame,
    setZones(next) {
      zones = next;
    },
    setPointer(x, y, active) {
      pointer.x = x;
      pointer.y = y;
      pointer.active = active;
    },
    refresh,
    stop,
  };
}
