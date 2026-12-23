import { passBack } from "@/lib/n1/motion/pass";

/**
 * The end of a pass the visitor took over (D37), the garage's and How I
 * work's, done once, in the event that ended it (never in a frame): the
 * track after the frame goes (`--rest: 0px`, which the section's CSS reads as
 * the track's height) and the page goes back by the scroll already spent in
 * it (`passBack`), so the frame stays where it is on the screen, nothing
 * there moves, and from then on the frame moves with the page, down or up:
 * no stretch is left where the frame holds still with nothing changing.
 *
 * The browser's own scroll anchoring is off for that change, so the page is
 * put back the same way in every browser, Safari's (which has none) included.
 */
export function restPass(section: HTMLElement, frame: HTMLElement) {
  const stick = parseFloat(getComputedStyle(frame).top) || 0;
  const back = passBack(stick - section.getBoundingClientRect().top, section.offsetHeight - frame.offsetHeight);
  const root = document.documentElement;
  root.style.overflowAnchor = "none";
  section.style.setProperty("--rest", "0px");
  if (back > 0) window.scrollBy({ top: -back, behavior: "instant" });
  requestAnimationFrame(() => root.style.removeProperty("overflow-anchor"));
}
