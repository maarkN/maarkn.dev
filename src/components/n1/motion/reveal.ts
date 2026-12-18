"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect } from "react";
import { MOTION_ATTR } from "@/lib/n1/motion-preference";

/**
 * Entering on scroll (`data-enter`, n1.css). In the HTML the attribute is
 * empty, the last frame: without JavaScript, in print and with reduced motion
 * everything is there. On the client, an element still below the screen
 * becomes `ready` (hidden, lower) and `seen` once it is 8% on screen, one
 * time; one already on screen is left alone, so nothing that was painted
 * blinks. Reaching it by keyboard shows it at once.
 */

const READY = "ready";
const SEEN = "seen";
let observer: IntersectionObserver | null = null;
let watching = 0;

function show(element: Element) {
  element.setAttribute("data-enter", SEEN);
  observer?.unobserve(element);
}

function onFocus(event: FocusEvent) {
  let node = event.target instanceof Element ? event.target.closest(`[data-enter="${READY}"]`) : null;
  while (node) {
    show(node);
    node = node.parentElement?.closest(`[data-enter="${READY}"]`) ?? null;
  }
}

function watch() {
  if (watching++ > 0) return;
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) if (entry.isIntersecting) show(entry.target);
    },
    { threshold: 0.08 },
  );
  document.addEventListener("focusin", onFocus);
}

function unwatch() {
  if (--watching > 0) return;
  observer?.disconnect();
  observer = null;
  document.removeEventListener("focusin", onFocus);
}

/** Starts the reveal of one element; the cleanup forgets it. */
export function observeReveal(element: Element): () => void {
  if (typeof IntersectionObserver === "undefined") return () => {};
  if (document.documentElement.getAttribute(MOTION_ATTR) === "reduce") return () => {};
  if (element.getAttribute("data-enter") !== "") return () => {};
  if (element.getBoundingClientRect().top < window.innerHeight) return () => {};
  watch();
  element.setAttribute("data-enter", READY);
  observer!.observe(element);
  return () => {
    // Left before it was seen (another page, the same document): it shows, never stays hidden.
    if (element.getAttribute("data-enter") === READY) element.setAttribute("data-enter", "");
    observer?.unobserve(element);
    unwatch();
  };
}

/** For an element rendered on the client: a ref that reveals it (it needs `data-enter=""`). */
export function useReveal<T extends Element>() {
  return useCallback((element: T | null) => (element ? observeReveal(element) : undefined), []);
}

/**
 * For the server's sections: every `[data-enter]` of the page, on each new
 * page. Rendered once, in the site's layout.
 */
export function RevealRoot() {
  const pathname = usePathname();
  useEffect(() => {
    const stops = [...document.querySelectorAll('#content [data-enter=""]')].map(observeReveal);
    return () => stops.forEach((stop) => stop());
  }, [pathname]);
  return null;
}
