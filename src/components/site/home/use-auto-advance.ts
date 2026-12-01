"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";

const STILL = "(prefers-reduced-motion: reduce)";

function subscribeMotion(notify: () => void) {
  const query = window.matchMedia?.(STILL);
  query?.addEventListener("change", notify);
  return () => query?.removeEventListener("change", notify);
}

/** Reduced motion. The server, which cannot know, says yes: nothing moves before React. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia?.(STILL).matches ?? false,
    () => true,
  );
}

/**
 * Calls `advance` every `interval` ms while `target` is on screen and the tab
 * is visible, until the visitor does anything inside it: a click, a key, the
 * focus. With reduced motion it never starts. Returns whether it stopped for
 * good, so the caller knows the visitor took over.
 */
export function useAutoAdvance(target: RefObject<HTMLElement | null>, advance: () => void, interval = 6000): boolean {
  const still = useReducedMotion();
  const [visible, setVisible] = useState(false);
  const [touched, setTouched] = useState(false);
  const step = useRef(advance);

  useEffect(() => {
    step.current = advance;
  }, [advance]);

  useEffect(() => {
    const element = target.current;
    if (!element) return;
    const stop = () => setTouched(true);
    element.addEventListener("pointerdown", stop);
    element.addEventListener("keydown", stop);
    element.addEventListener("focusin", stop);
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting ?? false), { threshold: 0.35 });
    observer?.observe(element);
    return () => {
      element.removeEventListener("pointerdown", stop);
      element.removeEventListener("keydown", stop);
      element.removeEventListener("focusin", stop);
      observer?.disconnect();
    };
  }, [target]);

  useEffect(() => {
    if (still || touched || !visible) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) step.current();
    }, interval);
    return () => window.clearInterval(timer);
  }, [still, touched, visible, interval]);

  return touched;
}
