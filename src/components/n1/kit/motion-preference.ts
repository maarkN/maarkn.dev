"use client";
import { useSyncExternalStore } from "react";
import {
  MOTION_ATTR,
  MOTION_CHOICE_ATTR,
  MOTION_KEY,
  type MotionChoice,
} from "@/lib/n1/motion-preference";

/*
 * Reduced motion, on the client: the attribute on <html> is the state (the
 * boot script wrote it before React existed, n1.css reads it), storage only
 * keeps the choice and may be blocked. The footer's button calls
 * `setMotionPreference`; the motion engine and anything that animates from
 * JavaScript read `useReducedMotion` or `motionReduced()`.
 */

const listeners = new Set<() => void>();
let observer: MutationObserver | null = null;

/** Whether the page is in reduced motion now. Never `prefers-reduced-motion` directly: the footer's choice wins. */
export function motionReduced(): boolean {
  return typeof document !== "undefined" && document.documentElement.getAttribute(MOTION_ATTR) === "reduce";
}

/** Saves the choice and applies it at once. It wins over the system, in this visit and the next ones. */
export function setMotionPreference(choice: MotionChoice) {
  const root = document.documentElement;
  try {
    localStorage.setItem(MOTION_KEY, choice);
  } catch {
    /* blocked storage: the choice lasts until the page is left */
  }
  root.setAttribute(MOTION_CHOICE_ATTR, "");
  if (choice === "reduce") root.setAttribute(MOTION_ATTR, "reduce");
  else root.removeAttribute(MOTION_ATTR);
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  // The boot script follows the system on its own; one observer tells every reader.
  if (!observer && typeof MutationObserver !== "undefined") {
    observer = new MutationObserver(() => listeners.forEach((listener) => listener()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: [MOTION_ATTR] });
  }
  return () => {
    listeners.delete(notify);
    if (listeners.size === 0) {
      observer?.disconnect();
      observer = null;
    }
  };
}

/** Reduced motion, as a React value. `false` on the server, which cannot know it: what it hides waits for the client. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, motionReduced, () => false);
}
