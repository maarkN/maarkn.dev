import { clamp } from "./math";

/** Past this scroll (px), the top takes its solid background. */
export const SCROLLED_AT = 48;

export const isScrolled = (scrollY: number) => scrollY > SCROLLED_AT;

/**
 * `html` attribute while the top is scrolled: the top writes it, and the Rádio
 * button shows its compact form by it (chrome/chrome.module.css).
 */
export const SCROLLED_ATTR = "data-n1-scrolled";

/** The orange line under the top: how much of the page has been read, 0–1 (0 on a page shorter than the screen). */
export function readingProgress(scrollY: number, scrollHeight: number, viewport: number): number {
  const room = scrollHeight - viewport;
  return room <= 0 ? 0 : clamp(Math.max(0, scrollY) / room);
}

/** The reading line of the top: a section is current once its top is above this share of the screen. */
export const READING_LINE = 0.46;

/**
 * The item of the top that is current: the last section whose top has passed
 * the reading line, so a section without an item (the talk after the
 * projects) keeps the one before it. None before the first and once the
 * contact (`end`) has reached the line. -1 for none.
 */
export function currentItem(tops: readonly number[], endTop: number, viewport: number): number {
  const line = viewport * READING_LINE;
  if (endTop <= line) return -1;
  for (let i = tops.length - 1; i >= 0; i--) if (tops[i] <= line) return i;
  return -1;
}
