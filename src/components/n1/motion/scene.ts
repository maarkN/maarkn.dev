"use client";

import { MOTION_ATTR } from "@/lib/n1/motion-preference";
import type { Box } from "@/lib/n1/motion/math";

/**
 * The motion engine of N1, on the page (T1, ADR 0006). One scheduler for the
 * whole document:
 *
 * - A scene registers with `registerScene({ element, read, write })` and gets
 *   back its cleanup. `read` measures (it runs for every scene first), `write`
 *   paints with what `read` returned; nothing reads the layout after a write
 *   in the same frame. `write` returns `true` to ask for one more frame (a
 *   dial still settling); with reduced motion that request is dropped, so a
 *   scene paints its still frame once and stops.
 * - `requestScene()` asks for a frame. There is at most one
 *   `requestAnimationFrame` pending, and none at all unless something asked:
 *   a scroll, a resize, a change of reduced motion, a scene coming near the
 *   screen, or a scene's own call (a click that replays the launch). A page
 *   standing still runs nothing.
 * - A scene with an `element` joins a frame only while that element is near
 *   the screen (IntersectionObserver, half a screen of margin). While it is
 *   away, the element loses `data-near`, and n1.css pauses every CSS loop
 *   inside it. A scene without an element (the top) joins every frame.
 * - `measure(element)` gives the element's box as the viewport sees it, from
 *   a cache in document coordinates: the layout is read once, and again only
 *   when a ResizeObserver says a size changed (the page, the element).
 * - Nothing runs with the tab hidden: the pending frame is cancelled and a
 *   frame is asked again when the tab comes back.
 */

export type FrameContext = {
  /** The frame's time (ms) and the time since the last frame (≥ 1 ms). */
  now: number;
  dt: number;
  /** The scroll position (never negative) and the viewport. */
  y: number;
  vh: number;
  vw: number;
  scrollHeight: number;
  /** Reduced motion (`html[data-motion="reduce"]`): paint the still frame. */
  reduced: boolean;
};

export type Scene<R = unknown> = {
  /** The element whose nearness to the screen lets the scene join a frame. */
  element?: Element | null;
  read?: (frame: FrameContext) => R;
  /** Paints; `true` asks for another frame. */
  write: (measured: R, frame: FrameContext) => boolean | void;
};

type Entry = Scene<unknown>;

const scenes = new Set<Entry>();
const near = new Set<Element>();
const boxes = new Map<Element, { top: number; height: number }>();
let pending = 0;
let lastTick = 0;
let started = false;
let intersections: IntersectionObserver | null = null;
let sizes: ResizeObserver | null = null;
let motion: MutationObserver | null = null;

const reducedNow = () => document.documentElement.getAttribute(MOTION_ATTR) === "reduce";

function paint(now: number) {
  pending = 0;
  const frame: FrameContext = {
    now,
    dt: Math.max(1, lastTick ? now - lastTick : 1000 / 60),
    y: Math.max(0, window.scrollY),
    vh: window.innerHeight,
    vw: window.innerWidth,
    scrollHeight: document.documentElement.scrollHeight,
    reduced: reducedNow(),
  };
  lastTick = now;
  const joining = [...scenes].filter((scene) => !scene.element || near.has(scene.element));
  const measured = joining.map((scene) => scene.read?.(frame));
  let again = false;
  joining.forEach((scene, i) => {
    if (scene.write(measured[i], frame)) again = true;
  });
  if (again && !frame.reduced) requestScene();
  else lastTick = 0;
}

/** Asks for one frame: every scene near the screen reads, then every one writes. */
export function requestScene() {
  if (pending || !started || document.hidden) return;
  pending = requestAnimationFrame(paint);
}

/** The element's box in the viewport, from the cache (read once, again only after a resize). */
export function measure(element: Element): Box & { bottom: number } {
  let box = boxes.get(element);
  if (!box) {
    const rect = element.getBoundingClientRect();
    box = { top: rect.top + window.scrollY, height: rect.height };
    boxes.set(element, box);
  }
  const top = box.top - window.scrollY;
  return { top, height: box.height, bottom: top + box.height };
}

const onScroll = () => requestScene();
const onResize = () => {
  boxes.clear();
  requestScene();
};
const onVisibility = () => {
  if (document.hidden) {
    cancelAnimationFrame(pending);
    pending = 0;
    lastTick = 0;
  } else requestScene();
};

function start() {
  started = true;
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);
  if (typeof IntersectionObserver !== "undefined") {
    intersections = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting) {
            near.add(target);
            target.setAttribute("data-near", "");
          } else {
            near.delete(target);
            target.removeAttribute("data-near");
          }
        }
        requestScene();
      },
      { rootMargin: "50% 0px" },
    );
  }
  if (typeof ResizeObserver !== "undefined") {
    sizes = new ResizeObserver(onResize);
    sizes.observe(document.documentElement);
  }
  if (typeof MutationObserver !== "undefined") {
    motion = new MutationObserver(() => requestScene());
    motion.observe(document.documentElement, { attributes: true, attributeFilter: [MOTION_ATTR] });
  }
}

function stop() {
  started = false;
  cancelAnimationFrame(pending);
  pending = 0;
  lastTick = 0;
  window.removeEventListener("scroll", onScroll);
  window.removeEventListener("resize", onResize);
  document.removeEventListener("visibilitychange", onVisibility);
  intersections?.disconnect();
  sizes?.disconnect();
  motion?.disconnect();
  intersections = sizes = null;
  motion = null;
  near.clear();
  boxes.clear();
}

/** Adds a scene; the cleanup takes it out (and stops everything when it was the last). */
export function registerScene<R>(scene: Scene<R>): () => void {
  const entry = scene as Entry;
  if (!started) start();
  scenes.add(entry);
  const { element } = scene;
  if (element) {
    if (intersections) intersections.observe(element);
    else near.add(element);
    sizes?.observe(element);
  }
  requestScene();
  return () => {
    scenes.delete(entry);
    if (element) {
      intersections?.unobserve(element);
      sizes?.unobserve(element);
      near.delete(element);
      boxes.delete(element);
      element.removeAttribute("data-near");
    }
    if (scenes.size === 0) stop();
  };
}
