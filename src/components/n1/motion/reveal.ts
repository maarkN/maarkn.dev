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
 * blinks. Reaching it by keyboard shows it at once, without the fade
 * (`data-instant`, n1.css): the focus ring never sits on content still
 * appearing.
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
    node.setAttribute("data-instant", "");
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
 * When the last `popstate` was: a page reached by going back or forward was
 * already seen, and the browser puts it where it was, so nothing of it enters
 * again (the cards of a list would rise one by one under the position it
 * comes back to).
 */
let traversedAt = -Infinity;
const TRAVERSAL_MS = 1000;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    traversedAt = performance.now();
  });
}

/**
 * For the server's sections: every `[data-enter]` of the page, on each new
 * page, except a page reached by going back or forward. Rendered once, in the
 * site's layout.
 */
export function RevealRoot() {
  const pathname = usePathname();
  useEffect(() => {
    if (performance.now() - traversedAt < TRAVERSAL_MS) return;
    const stops = [...document.querySelectorAll('#content [data-enter=""]')].map(observeReveal);
    return () => stops.forEach((stop) => stop());
  }, [pathname]);
  return null;
}
