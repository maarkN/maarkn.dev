"use client";

import type { ComponentType } from "react";
import { loadPart } from "@/components/n1/chrome/load-part";
import type { AppKey } from "@/lib/n1/phone/apps";
import type { DemoProps } from "./demos/types";
import type { ViewerProps } from "./viewer";

/*
 * The parts of the phone that are not in the home's first download (T7, spec
 * `site-seo-performance`): each demo and the expanded window. They come when
 * the projects near the screen, when the visitor points at, touches or
 * focuses an app, or at the latest when one is opened; until then the home
 * carries none of their code.
 */

type Module<P> = { default: ComponentType<P> };

export const DEMO_LOADERS: Record<AppKey, () => Promise<Module<DemoProps>>> = {
  "remote-harness": () => import("./demos/remote-harness"),
  dermagenix: () => import("./demos/dermagenix"),
  doctorx: () => import("./demos/doctorx"),
};

export const loadViewer = (): Promise<Module<ViewerProps>> => import("./viewer");

/** The demos already here, by app. */
export const demos: Partial<Record<AppKey, ComponentType<DemoProps>>> = {};

/**
 * Downloads a demo ahead of the click, quietly: a failure here says nothing,
 * and the click that follows tries again through `loadPart`, which does.
 */
export function prefetchDemo(key: AppKey) {
  if (demos[key]) return;
  DEMO_LOADERS[key]().then(
    (part) => {
      demos[key] = part.default;
    },
    () => {},
  );
}

/** The demo, downloaded now if it is not here yet; `null` when it did not come (`loadPart` said so). */
export async function loadDemo(key: AppKey): Promise<ComponentType<DemoProps> | null> {
  if (demos[key]) return demos[key];
  const part = await loadPart(DEMO_LOADERS[key]);
  if (part) demos[key] = part.default;
  return part?.default ?? null;
}

/** The demos that did not come for the scroll's pass: it does not ask for them again. */
const missing = new Set<AppKey>();

/**
 * The demo for the scroll's pass (D32), quietly, as a prefetch: the scroll is
 * not the visitor asking, so a failure shows no notice, and the pass does not
 * try that app again (every step would). The visitor's own opening still goes
 * through `loadDemo`, which tries again and says so. `null` when it did not come.
 */
export async function passDemo(key: AppKey): Promise<ComponentType<DemoProps> | null> {
  if (demos[key]) return demos[key];
  if (missing.has(key)) return null;
  try {
    const part = await DEMO_LOADERS[key]();
    demos[key] = part.default;
    return part.default;
  } catch {
    missing.add(key);
    return null;
  }
}

export function prefetchViewer() {
  loadViewer().catch(() => {});
}

/** Where each scrolling part of a demo was left: a closed window forgets it. */
const scrolls = new WeakMap<Element, number>();
/** Where the browser held a restore that did not fit: the scroll that follows is not the visitor's. */
const held = new WeakMap<Element, number>();

/**
 * Keeps, as the visitor scrolls, where each part of the demo marked
 * `data-scroll` is; the returned function stops. A part inside a closed
 * window has no layout, so its scroll can be neither read nor written then.
 */
export function keepScroll(demo: HTMLElement): () => void {
  const note = (event: Event) => {
    const part = event.target;
    if (!(part instanceof Element) || !part.matches("[data-scroll]")) return;
    const ours = held.get(part) === part.scrollTop;
    held.delete(part);
    if (!ours) scrolls.set(part, part.scrollTop);
  };
  demo.addEventListener("scroll", note, { capture: true, passive: true });
  return () => demo.removeEventListener("scroll", note, { capture: true });
}

/**
 * Puts each part of the demo back where it was scrolled to. Where it does not
 * fit (shorter than it was), it goes as far as it can, and the place it had
 * is kept for the next move.
 */
export function restoreScroll(demo: HTMLElement) {
  for (const part of demo.querySelectorAll("[data-scroll]")) {
    const top = scrolls.get(part);
    if (top === undefined || part.scrollTop === top) continue;
    part.scrollTop = top;
    if (part.scrollTop !== top && part.getClientRects().length > 0) held.set(part, part.scrollTop);
  }
}

/**
 * A phone zooms the page into a field whose text is under 16 px when a touch
 * focuses it, and the phone's fields are smaller. On a touch, before the field
 * takes the focus, its height is held and `data-typing` raises its text to
 * 16 px (`kit.module.css`), so nothing around it moves; it lets go when the
 * field loses the focus, or when the touch became a scroll and focused
 * nothing. A mouse or a keyboard leaves the fields as they are.
 */
export function keepFieldsStill(demo: HTMLElement): () => void {
  let field: HTMLInputElement | HTMLTextAreaElement | null = null;
  const release = () => {
    if (!field) return;
    field.style.blockSize = "";
    delete field.dataset.typing;
    field = null;
  };
  const down = (event: PointerEvent) => {
    const target = event.target;
    if (event.pointerType !== "touch" || !(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    if (target === field) return;
    release();
    target.style.blockSize = getComputedStyle(target).blockSize;
    target.dataset.typing = "";
    field = target;
  };
  const unused = () => {
    if (field && document.activeElement !== field) release();
  };
  const left = (event: FocusEvent) => {
    if (event.target === field) release();
  };
  demo.addEventListener("pointerdown", down, { capture: true, passive: true });
  demo.addEventListener("pointercancel", unused, { capture: true, passive: true });
  demo.addEventListener("click", unused, { capture: true, passive: true });
  demo.addEventListener("focusout", left, { capture: true });
  return () => {
    release();
    demo.removeEventListener("pointerdown", down, { capture: true });
    demo.removeEventListener("pointercancel", unused, { capture: true });
    demo.removeEventListener("click", unused, { capture: true });
    demo.removeEventListener("focusout", left, { capture: true });
  };
}

/**
 * Moves the demo's element between the phone and the expanded window (T7):
 * the same element, so what the visitor typed, the screen and every state
 * stay. Moving an element resets the scroll of what is inside it, which is
 * put back (`keepScroll`).
 */
export function moveDemo(demo: HTMLElement, into: HTMLElement) {
  if (demo.parentNode === into) return;
  into.append(demo);
  restoreScroll(demo);
}
